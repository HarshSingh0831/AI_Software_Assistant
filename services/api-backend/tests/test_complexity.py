from app.schemas.understanding import UnderstandingRequest
from app.services.understanding import understand


def result(source: str):
    return understand(UnderstandingRequest(file="complexity.py", language="python", content=source))


def test_constant_linear_nested_and_sequential_composition() -> None:
    assert result("x = 10").time_complexity == "O(1)"
    assert result("for i in range(n):\n    print(i)").time_complexity == "O(n)"
    assert (
        result("for i in range(n):\n    for j in range(n):\n        print(i,j)").time_complexity
        == "O(n^2)"
    )
    assert (
        result("for i in range(n):\n    print(i)\nfor j in range(n):\n    print(j)").time_complexity
        == "O(n)"
    )
    assert (
        result("for i in range(n):\n    print(i)\nfor j in range(m):\n    print(j)").time_complexity
        == "O(n + m)"
    )


def test_binary_search_and_sorting() -> None:
    binary = """while low <= high:
    mid = (low + high) // 2
    if values[mid] == target:
        return mid
    if values[mid] < target:
        low = mid + 1
    else:
        high = mid - 1
"""
    assert result(binary).time_complexity == "O(log n)"
    sorting = result("values.sort()")
    assert sorting.time_complexity == "O(n log n)"
    assert sorting.complexity.assumptions


def test_recursion_unknown_calls_and_collection_growth() -> None:
    factorial = result("def calculate(n):\n    if n <= 1: return 1\n    return n * calculate(n-1)")
    assert (factorial.time_complexity, factorial.space_complexity) == ("O(n)", "O(n)")
    fibonacci = result(
        "def calculate(n):\n    if n <= 1: return n\n    return calculate(n-1) + calculate(n-2)"
    )
    assert (fibonacci.time_complexity, fibonacci.space_complexity) == ("O(2^n)", "O(n)")
    unknown = result("magic_algorithm(data)")
    assert (unknown.time_complexity, unknown.space_complexity) == ("UNKNOWN", "UNKNOWN")
    growing_list = result("output = []\nfor item in values:\n    output.append(item)")
    growing_dict = result("output = {}\nfor item in values:\n    output[item] = True")
    assert growing_list.space_complexity == "O(n)"
    assert growing_dict.space_complexity == "O(n)"
