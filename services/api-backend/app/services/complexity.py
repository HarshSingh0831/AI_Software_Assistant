import ast
import re
from dataclasses import dataclass

from app.schemas.understanding import ComplexityConfidence, ComplexityResult


@dataclass(frozen=True)
class _Term:
    value: str
    dimensions: tuple[str, ...] = ()


def analyze_complexity(language: str, content: str) -> ComplexityResult:
    if language.lower() in {"python", "py"}:
        try:
            return _analyze_python(ast.parse(content))
        except SyntaxError:
            return ComplexityResult(
                time="UNKNOWN",
                space="UNKNOWN",
                confidence=ComplexityConfidence.UNKNOWN,
                reasoning=(
                    "Complexity cannot be determined until the Python syntax is complete and valid."
                ),
                assumptions=[],
            )
    return _analyze_tolerant(language, content)


def _analyze_python(tree: ast.Module) -> ComplexityResult:
    assumptions: list[str] = []
    time_terms: list[_Term] = []
    recursive_space = False
    known_sort = False
    unknown_calls: list[str] = []

    for function in [
        node for node in ast.walk(tree) if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef)
    ]:
        calls = [
            node
            for node in ast.walk(function)
            if isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == function.name
        ]
        if len(calls) >= 2:
            time_terms.append(_Term("O(2^n)", ("n",)))
            recursive_space = True
            assumptions.append("The recursive branches decrease toward the visible base case.")
        elif len(calls) == 1:
            time_terms.append(_Term("O(n)", ("n",)))
            recursive_space = True
            assumptions.append(
                "The recursive argument decreases by a constant amount toward a base case."
            )

    for statement in tree.body:
        if isinstance(statement, ast.For | ast.While):
            time_terms.append(_loop_term(statement))

    for call in [node for node in ast.walk(tree) if isinstance(node, ast.Call)]:
        name = _call_name(call)
        if name in {"sorted", "list.sort"} or name.endswith(".sort"):
            known_sort = True
        elif (
            name
            and not _is_known_constant_call(name)
            and not _is_local_collection_operation(tree, call)
            and not _is_defined_call(tree, name)
        ):
            unknown_calls.append(name)
    if known_sort:
        time_terms.append(_Term("O(n log n)", ("n",)))
        assumptions.append("Python's comparison-based built-in sorting behavior is assumed.")

    time = _compose_sequential(time_terms)
    if unknown_calls:
        names = ", ".join(sorted(set(unknown_calls))[:3])
        known = _compose_sequential(time_terms) if time_terms else "no growing visible operation"
        return ComplexityResult(
            time="UNKNOWN",
            space="UNKNOWN",
            confidence=ComplexityConfidence.UNKNOWN,
            reasoning=(
                f"The visible contribution is {known}, but Aether cannot determine total "
                "complexity "
                f"because the implementation of {names} is not available."
            ),
            assumptions=[],
        )
    if not time_terms:
        time = "O(1)"

    growing = _growing_local_collections(tree)
    space = "O(n)" if recursive_space or growing else "O(1)"
    if recursive_space:
        space_reason = "Recursive calls can create a call stack whose depth grows with n."
    elif growing:
        space_reason = "A locally created collection grows as the input is processed."
    else:
        space_reason = (
            "Only a fixed amount of additional storage is visible; input storage is excluded."
        )
    reason = _time_reason(time)
    return ComplexityResult(
        time=time,
        space=space,
        confidence=ComplexityConfidence.HIGH if time != "UNKNOWN" else ComplexityConfidence.UNKNOWN,
        reasoning=f"{reason} {space_reason}",
        assumptions=assumptions,
    )


def _loop_term(node: ast.For | ast.While) -> _Term:
    if isinstance(node, ast.While) and _is_halving_search(node):
        return _Term("O(log n)", ("n",))
    dimension = _loop_dimension(node)
    child_terms = [
        _loop_term(child) for child in node.body if isinstance(child, ast.For | ast.While)
    ]
    if not child_terms:
        return _Term(f"O({dimension})", (dimension,))
    child = _dominant(child_terms)
    dimensions = (dimension, *child.dimensions)
    if len(set(dimensions)) == 1:
        return _Term(f"O({dimension}^{len(dimensions)})", dimensions)
    return _Term(f"O({'*'.join(dimensions)})", dimensions)


def _loop_dimension(node: ast.For | ast.While) -> str:
    if isinstance(node, ast.For):
        iterator = node.iter
        if (
            isinstance(iterator, ast.Call)
            and isinstance(iterator.func, ast.Name)
            and iterator.func.id == "range"
        ):
            if iterator.args:
                value = iterator.args[-1]
                if isinstance(value, ast.Name):
                    return value.id
                if (
                    isinstance(value, ast.Call)
                    and isinstance(value.func, ast.Name)
                    and value.func.id == "len"
                    and value.args
                ):
                    return _safe_name(value.args[0])
            return "n"
        return "n"
    return "n"


def _is_halving_search(node: ast.While) -> bool:
    midpoint = False
    bounds: set[str] = set()
    for child in ast.walk(node):
        if isinstance(child, ast.Assign):
            text = ast.unparse(child.value)
            target = ast.unparse(child.targets[0])
            if (
                isinstance(child.value, ast.BinOp)
                and isinstance(child.value.op, ast.FloorDiv | ast.Div)
                and "2" in text
            ):
                midpoint = True
                bounds.add(target)
            if any(token in target.lower() for token in ("low", "high", "left", "right")) and any(
                token in text.lower() for token in ("mid", "middle")
            ):
                bounds.add(target)
    return midpoint and len(bounds) >= 2


def _growing_local_collections(tree: ast.Module) -> bool:
    local: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.List | ast.Dict | ast.Set):
            local.update(target.id for target in node.targets if isinstance(target, ast.Name))
    for loop in [node for node in ast.walk(tree) if isinstance(node, ast.For | ast.While)]:
        for node in ast.walk(loop):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id in local
                and node.func.attr in {"append", "add", "extend", "insert", "update", "setdefault"}
            ):
                return True
            if isinstance(node, ast.Assign) and any(
                isinstance(target, ast.Subscript)
                and isinstance(target.value, ast.Name)
                and target.value.id in local
                for target in node.targets
            ):
                return True
    return False


def _compose_sequential(terms: list[_Term]) -> str:
    if not terms:
        return "O(1)"
    if any(term.value == "O(2^n)" for term in terms):
        return "O(2^n)"
    if any(term.value == "O(n^2)" for term in terms):
        return "O(n^2)"
    if any(term.value == "O(n log n)" for term in terms):
        return "O(n log n)"
    dimensions: list[str] = []
    for term in terms:
        if len(term.dimensions) > 1:
            return term.value
        if term.dimensions and term.dimensions[0] not in dimensions:
            dimensions.append(term.dimensions[0])
    if len(dimensions) > 1:
        return f"O({' + '.join(dimensions)})"
    return _dominant(terms).value


def _dominant(terms: list[_Term]) -> _Term:
    order = {"O(1)": 0, "O(log n)": 1, "O(n)": 2, "O(n log n)": 3, "O(n^2)": 4, "O(2^n)": 5}
    return max(terms, key=lambda term: order.get(term.value, 3))


def _call_name(call: ast.Call) -> str:
    return ast.unparse(call.func)


def _is_defined_call(tree: ast.Module, name: str) -> bool:
    root = name.split(".")[0]
    return any(
        isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name == root
        for node in tree.body
    )


def _is_known_constant_call(name: str) -> bool:
    return name in {
        "print",
        "range",
        "len",
        "int",
        "str",
        "float",
        "bool",
        "enumerate",
        "zip",
        "abs",
        "list",
        "dict",
        "set",
    }


def _is_local_collection_operation(tree: ast.Module, call: ast.Call) -> bool:
    if not isinstance(call.func, ast.Attribute) or not isinstance(call.func.value, ast.Name):
        return False
    local = {
        target.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.List | ast.Dict | ast.Set)
        for target in node.targets
        if isinstance(target, ast.Name)
    }
    return call.func.value.id in local and call.func.attr in {
        "append",
        "add",
        "extend",
        "insert",
        "update",
        "setdefault",
    }


def _safe_name(node: ast.AST) -> str:
    try:
        return ast.unparse(node)
    except ValueError:
        return "n"


def _time_reason(value: str) -> str:
    return {
        "O(1)": "The visible operations perform a fixed amount of work.",
        "O(log n)": "The remaining search range is approximately halved each iteration.",
        "O(n)": "The dominant work grows once for each of n input items or recursive levels.",
        "O(n log n)": "Sorting performs comparison-based work that grows as n log n.",
        "O(n^2)": "A loop over n items is nested inside another loop over n items.",
        "O(2^n)": "Multiple recursive branches expand the number of calls exponentially.",
    }.get(value, f"Sequential independent work composes as {value}.")


def _analyze_tolerant(language: str, content: str) -> ComplexityResult:
    known_sort = bool(re.search(r"(?:\.sort\s*\(|\bsorted\s*\()", content))
    loops = len(re.findall(r"\b(?:for|while|foreach)\b", content))
    nested = bool(re.search(r"\b(?:for|while)\b[^{}]*\{[\s\S]*?\b(?:for|while)\b", content))
    call = re.search(r"\b([A-Za-z_$][\w$.]*)\s*\(", content)
    known_calls = {"print", "printf", "println", "console.log", "System.out.println"}
    if known_sort:
        return ComplexityResult(
            time="O(n log n)",
            space="UNKNOWN",
            confidence=ComplexityConfidence.MEDIUM,
            reasoning="A known built-in sorting operation is used.",
            assumptions=[f"The standard {language} sorting implementation is assumed."],
        )
    if nested:
        return ComplexityResult(
            time="O(n^2)",
            space="O(1)",
            confidence=ComplexityConfidence.MEDIUM,
            reasoning="Two loops are structurally nested.",
            assumptions=["Both loop bounds grow with n."],
        )
    if loops:
        return ComplexityResult(
            time="O(n)",
            space="O(1)",
            confidence=ComplexityConfidence.MEDIUM,
            reasoning="A visible loop grows with its input.",
            assumptions=["The loop bound grows with n."],
        )
    if call and call.group(1) not in known_calls:
        return ComplexityResult(
            time="UNKNOWN",
            space="UNKNOWN",
            confidence=ComplexityConfidence.UNKNOWN,
            reasoning=(
                "Aether cannot determine complexity because the implementation of "
                f"{call.group(1)} is not available."
            ),
            assumptions=[],
        )
    return ComplexityResult(
        time="O(1)",
        space="O(1)",
        confidence=ComplexityConfidence.MEDIUM,
        reasoning="Only fixed-cost visible statements are present.",
        assumptions=[],
    )
