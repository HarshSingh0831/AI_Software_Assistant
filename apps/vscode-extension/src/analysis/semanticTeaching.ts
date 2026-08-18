import type { ProgramSyntaxNode } from '@aether/shared-types';

export type SemanticCategory =
  | 'assignment'
  | 'augmented-assignment'
  | 'comparison'
  | 'binary-expression'
  | 'function-call'
  | 'index-access'
  | 'member-access'
  | 'comment'
  | 'condition'
  | 'loop'
  | 'function'
  | 'class'
  | 'return'
  | 'import'
  | 'try-catch'
  | 'unknown';

export interface SemanticLine {
  category: SemanticCategory;
  explanation: string;
}

export function explainSemanticLine(
  code: string,
  language: string,
  syntax: ProgramSyntaxNode[] = [],
  incomplete = false,
): SemanticLine {
  const text = code.trim();
  if (!text)
    return semantic(
      'unknown',
      'This line is empty. Move the cursor to a line of code to learn what it does.',
    );
  if (isComment(text, language))
    return semantic(
      'comment',
      'This is a comment. Comments are notes for people reading the code and normally are not executed as program instructions.',
    );
  if (incomplete && looksLikeUnfinishedStatement(text))
    return semantic('unknown', provisionalExplanation(text));

  const augmented = /^([A-Za-z_$][\w$]*)\s*([+\-*/%])=\s*(.+);?$/.exec(text);
  if (augmented?.[1] && augmented[2] && augmented[3]) {
    const operation = operatorName(augmented[2]);
    return semantic(
      'augmented-assignment',
      `${augmented[1]} already contains a value. ${augmented[2]}= means ${operation} the value on the right to ${augmented[1]} and save the new result back into ${augmented[1]}. This is shorthand for ${augmented[1]} = ${augmented[1]} ${augmented[2]} ${augmented[3].replace(/;$/, '')}.`,
    );
  }

  const assignment =
    /^(?:(?:const|let|var|final)\s+)?(?:[A-Za-z_$][\w$<>?,]*\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*([^=].*?);?$/.exec(
      text,
    );
  if (assignment?.[1] && assignment[2]) return explainAssignment(assignment[1], assignment[2]);

  const comparison = /^(.+?)\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+?);?$/.exec(text.replace(/:$/, ''));
  if (comparison?.[1] && comparison[2] && comparison[3])
    return semantic(
      'comparison',
      comparisonExplanation(comparison[1], comparison[2], comparison[3], language),
    );

  const output = outputCall(text, language);
  if (output) return output;

  const index = /^([A-Za-z_$][\w$]*)\s*\[\s*(.+?)\s*\]\s*;?$/.exec(text);
  if (index?.[1] && index[2]) {
    const zero = isZeroIndexed(language) ? ' In this language, indexing begins at zero.' : '';
    return semantic(
      'index-access',
      `${index[1]} refers to a collection. [${index[2]}] accesses the item at index ${index[2]}.${zero}`,
    );
  }

  const member = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\s*;?$/.exec(text);
  if (member?.[1] && member[2])
    return semantic(
      'member-access',
      `${member[1]} refers to an object or value. .${member[2]} accesses the member or property called ${member[2]}.`,
    );
  if (/^(?:if|elif|else if|switch)\b/.test(text))
    return semantic(
      'condition',
      'This condition compares or checks values. The result decides which block of instructions runs.',
    );
  if (/^(?:for|while|foreach)\b/.test(text))
    return semantic(
      'loop',
      `This starts a loop, which repeats the code in its block. ${loopHeaderExplanation(text)}`,
    );
  if (
    /^(?:def|function|async\s+function)\b/.test(text) ||
    syntax.some((node) => node.kind === 'function')
  )
    return semantic('function', functionExplanation(text));
  if (/^(?:class|interface|struct)\b/.test(text))
    return semantic(
      'class',
      'This defines a class or type. It groups related data with behavior and can be used to create objects.',
    );
  if (/^return\b/.test(text))
    return semantic(
      'return',
      'This return statement finishes the current function and sends the result back to the code that called it.',
    );
  if (/^(?:import|from|require|#include|using)\b/.test(text))
    return semantic(
      'import',
      'This import makes code from another module or library available in this file.',
    );
  if (/^(?:try|except|catch|finally)\b/.test(text))
    return semantic(
      'try-catch',
      'This is error-handling code. It runs protected work and handles a matching failure without crashing the whole program.',
    );
  if (/^[A-Za-z_$][\w$.]*\s*\(/.test(text))
    return semantic(
      'function-call',
      'This calls a function. The implementation is not visible on this line, so Aether will not assume what the function does. Values inside the parentheses are arguments passed to it.',
    );
  return semantic(
    'unknown',
    'Aether can see this statement, but cannot explain this construct confidently yet.',
  );
}

function explainAssignment(name: string, raw: string): SemanticLine {
  const value = raw.replace(/;$/, '').trim();
  const binary = /^([-+]?\d+(?:\.\d+)?)\s*([+\-*/])\s*([-+]?\d+(?:\.\d+)?)$/.exec(value);
  if (binary?.[1] && binary[2] && binary[3]) {
    const result = evaluateNumbers(Number(binary[1]), binary[2], Number(binary[3]));
    return semantic(
      'binary-expression',
      `${binary[1]} and ${binary[3]} are number literals. ${binary[2]} is the ${operatorName(binary[2])} operator. The expression produces ${result}. ${result} is then stored in ${name}.`,
    );
  }
  const description = describeLiteral(value);
  return semantic(
    'assignment',
    `You created or updated a variable named ${name}. A variable is a named place used to store information. Here you stored ${description} inside ${name}. Whenever the program uses ${name} later, it can access this value.`,
  );
}

function outputCall(text: string, language: string): SemanticLine | undefined {
  const definitions: Array<[RegExp, string, string[]]> = [
    [/^print\s*\((.*)\)\s*;?$/, "Python's built-in print() function", ['python', 'py']],
    [
      /^console\.log\s*\((.*)\)\s*;?$/,
      'console.log()',
      ['javascript', 'javascriptreact', 'typescript', 'typescriptreact'],
    ],
    [/^System\.out\.println\s*\((.*)\)\s*;?$/, 'System.out.println()', ['java']],
    [/^printf\s*\((.*)\)\s*;?$/, 'printf()', ['c', 'cpp', 'c++']],
    [/^(?:std::)?cout\s*<<\s*(.*);?$/, 'cout', ['cpp', 'c++']],
  ];
  for (const [pattern, name, languages] of definitions) {
    const match = pattern.exec(text);
    if (!match?.[1] || !languages.includes(language.toLowerCase())) continue;
    const argument = match[1].trim();
    const literal = describeLiteral(argument);
    const shown = quotedValue(argument);
    return semantic(
      'function-call',
      `${name} displays output on the screen. Its argument is ${literal}.${shown === undefined ? '' : ` When this line runs, the displayed text is:\n\n${shown}`}`,
    );
  }
  return undefined;
}

function comparisonExplanation(
  left: string,
  operator: string,
  right: string,
  language: string,
): string {
  const meaning: Record<string, string> = {
    '==': 'equal to',
    '===': 'strictly equal to',
    '!=': 'not equal to',
    '!==': 'strictly not equal to',
    '>': 'greater than',
    '<': 'less than',
    '>=': 'greater than or equal to',
    '<=': 'less than or equal to',
  };
  const booleans = ['python', 'py'].includes(language.toLowerCase())
    ? 'True or False'
    : 'true or false';
  return `${operator} compares two values. It asks whether ${left.trim()} is ${meaning[operator]} ${right.trim()}. The result will be either ${booleans}.`;
}

function provisionalExplanation(text: string): string {
  if (/^(?:p|pr|pri|prin|print)(?:\(|$)/.test(text))
    return 'You are currently writing a print statement. Its argument or string is still incomplete.';
  if (/^if\b/.test(text))
    return 'You are currently writing a condition. The comparison or block header is still incomplete.';
  if (/^(?:for|while)\b/.test(text))
    return 'You are currently writing a loop header. It is not complete yet.';
  if (/^(?:def|function)\b/.test(text))
    return 'You are currently writing a function definition. Its name, parameters, or block is still incomplete.';
  return 'You are still writing this statement. Aether will update the explanation when the syntax becomes complete.';
}

function looksLikeUnfinishedStatement(text: string): boolean {
  return (
    /[({[,:.]$/.test(text) ||
    hasUnclosedQuote(text) ||
    /^(?:for|def|class)$/.test(text) ||
    /(?:==|!=|>=|<=|>|<|=)\s*$/.test(text)
  );
}

function isComment(text: string, language: string): boolean {
  if (['python', 'py', 'ruby', 'shellscript', 'yaml'].includes(language.toLowerCase()))
    return text.startsWith('#');
  return text.startsWith('//') || text.startsWith('/*') || text.startsWith('*');
}

function isZeroIndexed(language: string): boolean {
  return [
    'python',
    'py',
    'javascript',
    'javascriptreact',
    'typescript',
    'typescriptreact',
    'java',
    'c',
    'cpp',
    'c++',
    'csharp',
    'go',
    'rust',
  ].includes(language.toLowerCase());
}

function describeLiteral(value: string): string {
  const text = value.trim();
  if (/^[-+]?\d+$/.test(text)) return `the integer value ${text}. An integer is a whole number`;
  if (/^[-+]?\d*\.\d+$/.test(text))
    return `the floating-point value ${text}, a number with a decimal part`;
  if (/^(?:true|false|True|False)$/.test(text))
    return `the Boolean value ${text}, which represents true or false`;
  if (quotedValue(text) !== undefined)
    return `the string ${text}. A string is text enclosed in quotation marks`;
  if (/^\[.*\]$/.test(text)) return 'a list containing several values in order';
  if (/^\{.*\}$/.test(text)) return 'a dictionary, map, or object collection';
  return `the result of the expression ${text}`;
}

function quotedValue(value: string): string | undefined {
  const text = value.trim();
  return text.length >= 2 && ['"', "'", '`'].includes(text[0] ?? '') && text.at(-1) === text[0]
    ? text.slice(1, -1)
    : undefined;
}

function evaluateNumbers(left: number, operator: string, right: number): number {
  if (operator === '+') return left + right;
  if (operator === '-') return left - right;
  if (operator === '*') return left * right;
  return left / right;
}

function operatorName(operator: string): string {
  return (
    (
      {
        '+': 'addition',
        '-': 'subtraction',
        '*': 'multiplication',
        '/': 'division',
        '%': 'remainder',
      } as Record<string, string>
    )[operator] ?? 'arithmetic'
  );
}

function loopHeaderExplanation(text: string): string {
  const range = /range\s*\((.*?)\)/.exec(text);
  return range?.[1]
    ? `range(${range[1]}) supplies the values used for each repetition.`
    : 'The loop header controls when and how repetition happens.';
}

function functionExplanation(text: string): string {
  const match = /(?:def|function)\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)/.exec(text);
  if (!match?.[1]) return 'This defines a reusable function.';
  const parameters = match[2]?.trim();
  return `This defines a function named ${match[1]}. ${parameters ? `Its parameters ${parameters} receive values from callers.` : 'It has no declared parameters.'} The function body contains its reusable instructions.`;
}

function hasUnclosedQuote(text: string): boolean {
  return ['"', "'", '`'].some(
    (quote) => [...text].filter((character) => character === quote).length % 2 === 1,
  );
}

function semantic(category: SemanticCategory, explanation: string): SemanticLine {
  return { category, explanation };
}
