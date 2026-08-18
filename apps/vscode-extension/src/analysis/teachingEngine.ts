import { createHash } from 'node:crypto';

import type { UnderstandingResponse } from '@aether/shared-types';

import { explainSemanticLine } from './semanticTeaching';

export interface TeachingExplanation {
  activeDocument: string;
  analysisStatus: 'ready' | 'provisional' | 'invalid' | 'limited' | 'offline';
  block: { title: string; code: string; explanation: string };
  changedLine: number;
  complexity: {
    time: string;
    timeReason: string;
    space: string;
    spaceReason: string;
  };
  currentLine: { number: number; code: string; explanation: string };
  cursorLine: number;
  language: string;
  summary: string;
}

export interface TeachingInput {
  content: string;
  cursorLine: number;
  changedLine: number;
  document: string;
  language: string;
  understanding?: UnderstandingResponse;
}

export interface LanguageAnalyzer {
  ids: readonly string[];
  outputFunction: string;
  pythonStyleBlocks: boolean;
}

const LANGUAGE_ANALYZERS: readonly LanguageAnalyzer[] = [
  {
    ids: ['python', 'py'],
    outputFunction: "Python's built-in print() function",
    pythonStyleBlocks: true,
  },
  {
    ids: ['javascript', 'javascriptreact', 'typescript', 'typescriptreact'],
    outputFunction: 'console.log()',
    pythonStyleBlocks: false,
  },
  { ids: ['java'], outputFunction: 'System.out.println()', pythonStyleBlocks: false },
  { ids: ['cpp', 'c++'], outputFunction: 'cout', pythonStyleBlocks: false },
];

const GENERIC_ANALYZER: LanguageAnalyzer = {
  ids: [],
  outputFunction: 'This output function',
  pythonStyleBlocks: false,
};

export function teachingCacheKey(input: TeachingInput, version: number): string {
  const hash = createHash('sha256').update(input.content).digest('hex');
  return `${input.document}:${version}:${input.cursorLine}:${input.changedLine}:${input.language}:${hash}`;
}

export function documentParseCacheKey(input: TeachingInput, version: number): string {
  const hash = createHash('sha256').update(input.content).digest('hex');
  return `${input.document}:${version}:${input.language}:${hash}`;
}

export function explainCode(input: TeachingInput): TeachingExplanation {
  const lines = input.content.split(/\r?\n/);
  const cursorLine = clamp(input.cursorLine, 0, Math.max(0, lines.length - 1));
  const code = lines[cursorLine]?.trim() ?? '';
  const incomplete = input.understanding?.incomplete ?? looksIncomplete(input.content, code);
  const activelyTyping = looksActivelyIncomplete(code);
  const block = findBlock(lines, cursorLine, input.language, input.understanding);
  const complexity = explainComplexity(input.content, input.understanding);
  return {
    activeDocument: input.document,
    analysisStatus: input.understanding
      ? incomplete
        ? activelyTyping
          ? 'provisional'
          : 'invalid'
        : 'ready'
      : incomplete
        ? 'provisional'
        : 'limited',
    block: {
      title: block.title,
      code: block.lines.join('\n').trim(),
      explanation: explainBlock(block.lines, block.title, input.language),
    },
    changedLine: input.changedLine + 1,
    complexity,
    currentLine: {
      number: cursorLine + 1,
      code,
      explanation: explainLine(
        code,
        input.language,
        incomplete,
        input.understanding?.syntax.filter((node) => node.line === cursorLine + 1),
      ),
    },
    cursorLine: cursorLine + 1,
    language: input.language,
    summary: summarize(lines, input.language, input.understanding),
  };
}

function explainLine(
  code: string,
  language: string,
  incomplete: boolean,
  syntax: UnderstandingResponse['syntax'] = [],
): string {
  const semantic = explainSemanticLine(code, language, syntax, incomplete);
  if (semantic.category !== 'unknown' || incomplete || !code) return semantic.explanation;
  if (!code) return 'This line is empty. Move the cursor to a line of code to learn what it does.';
  if (/^(?:p|pr|pri|prin|print)$/.test(code))
    return 'You appear to be starting Python’s print function. Keep typing; Aether will explain the completed output statement without treating this temporary text as an error.';
  const print = /^(?:print|console\.log|System\.out\.println|cout\s*<<)\s*\(?\s*([\s\S]*)/.exec(
    code,
  );
  if (print) {
    const value = print[1]
      .replace(/[);]+\s*$/, '')
      .replace(/;$/, '')
      .trim();
    if (incomplete || hasUnclosedQuote(code) || /\($/.test(code)) {
      return 'You are currently writing an output statement. Its argument or text is still incomplete, so Aether will update this explanation when you finish it.';
    }
    const shown = quotedValue(value);
    const output =
      shown === undefined ? '' : ` When this line runs, the output will be:\n\n${shown}`;
    return `${analyzerFor(language).outputFunction} displays a value on the screen. ${explainExpression(value)}${output}`;
  }
  const assignment =
    /^(?:(?:const|let|var|final)\s+)?(?:[A-Za-z_$][\w$<>?,]*\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*([^=][\s\S]*)$/.exec(
      code.replace(/;$/, ''),
    );
  if (assignment) {
    const [, name, rawValue] = assignment;
    if (!name || rawValue === undefined) return 'You are writing an assignment.';
    const value = rawValue.trim();
    return `You created or updated a variable named ${name}. A variable is a named place used to store information. Here you stored ${describeLiteral(value)} inside ${name}. Whenever the program uses ${name} later, it can access this value.`;
  }
  if (/^(?:for|while)\b/.test(code))
    return `You are starting a loop. A loop repeats the indented or enclosed block. ${explainLoopHeader(code)}`;
  if (/^(?:if|else if|elif|switch)\b/.test(code))
    return 'You are writing a condition. The program checks this expression and chooses which block should run based on whether the condition matches.';
  if (
    /^(?:def|function|async\s+function|(?:public|private|protected|static|async)\s+.*\()/.test(code)
  )
    return 'You are defining a function: a named, reusable group of instructions. Its parameters receive values from the code that calls it.';
  if (/^(?:return)\b/.test(code))
    return 'This return statement finishes the current function and sends its result back to the code that called it.';
  if (/^(?:import|from|require|#include|using)\b/.test(code))
    return 'This import makes code from another module or library available in this file.';
  if (/^[A-Za-z_$][\w$.]*\s*\(/.test(code))
    return 'This line calls a function. The name before the parentheses selects the action, and values inside the parentheses are arguments passed to it.';
  if (incomplete)
    return 'You are still writing this statement. Aether is keeping the explanation provisional until the syntax is complete.';
  return 'This statement contributes to the current block. Aether can identify its surrounding structure, but this language construct needs deeper analysis for a more specific explanation.';
}

function findBlock(
  lines: string[],
  cursor: number,
  language: string,
  understanding?: UnderstandingResponse,
): { title: string; lines: string[] } {
  const cursorNumber = cursor + 1;
  const parsedBlock = understanding?.syntax
    .filter(
      (node) =>
        ['for', 'while', 'loop', 'condition', 'function', 'class', 'try', 'catch'].includes(
          node.kind,
        ) &&
        node.end_line !== undefined &&
        node.line <= cursorNumber &&
        node.end_line >= cursorNumber,
    )
    .sort((left, right) => left.end_line! - left.line - (right.end_line! - right.line))[0];
  if (parsedBlock?.end_line !== undefined) {
    return {
      title: parsedBlockTitle(parsedBlock.kind),
      lines: lines.slice(parsedBlock.line - 1, parsedBlock.end_line),
    };
  }
  const pythonLike = analyzerFor(language).pythonStyleBlocks || language.toLowerCase() === 'yaml';
  for (let start = cursor; start >= 0; start -= 1) {
    const text = lines[start] ?? '';
    const trimmed = text.trim();
    const title = blockTitle(trimmed);
    if (!title) continue;
    if (pythonLike) {
      const indent = text.length - text.trimStart().length;
      let end = start + 1;
      while (end < lines.length) {
        const candidate = lines[end] ?? '';
        if (candidate.trim() && candidate.length - candidate.trimStart().length <= indent) break;
        end += 1;
      }
      if (cursor < end) return { title, lines: lines.slice(start, end) };
      if (cursor === start + 1 && !blockTitle(lines[cursor]?.trim() ?? ''))
        return { title, lines: lines.slice(start, cursor + 1) };
    } else {
      let depth = 0;
      let opened = false;
      for (let end = start; end < lines.length; end += 1) {
        for (const character of lines[end] ?? '') {
          if (character === '{') {
            depth += 1;
            opened = true;
          } else if (character === '}') depth -= 1;
        }
        if (cursor <= end && (!opened || depth > 0))
          return { title, lines: lines.slice(start, end + 1) };
        if (opened && depth <= 0) break;
      }
    }
  }
  return { title: 'Top-level code', lines: [lines[cursor] ?? ''] };
}

function blockTitle(line: string): string | undefined {
  if (/^(?:for|while)\b/.test(line)) return /for\b/.test(line) ? 'For loop' : 'While loop';
  if (/^(?:if|elif|else if|else|switch|case)\b/.test(line)) return 'Conditional block';
  if (/^(?:def|function|async\s+function)\b|\([^)]*\)\s*(?:=>|\{)/.test(line)) return 'Function';
  if (/^(?:class|interface|struct)\b/.test(line)) return 'Class or type';
  if (/^(?:try|except|catch|finally)\b/.test(line)) return 'Error-handling block';
  return undefined;
}

function explainBlock(lines: string[], title: string, language: string): string {
  const source = lines.join('\n');
  if (/loop/i.test(title)) {
    const indexed = /range\s*\(\s*len\s*\(([^)]+)\)\s*\)/.exec(source);
    if (indexed?.[1])
      return `This loop goes through the positions in ${indexed[1].trim()}. range(len(...)) creates those positions. On each repetition, the loop variable represents the current position; indexing retrieves the value there, and the body processes it.`;
    return `This ${title.toLowerCase()} repeats its body. The header decides which values or condition control repetition, and the indented or braced lines run on each repetition.`;
  }
  if (/function/i.test(title))
    return 'This function groups reusable instructions. Inputs arrive through its parameters, its body performs the work, and a return statement can send a result back.';
  if (/conditional/i.test(title))
    return 'This block checks a condition and runs only the branch whose condition matches.';
  if (/class|type/i.test(title))
    return 'This block defines a reusable type that can group data with related behavior.';
  if (/error/i.test(title))
    return 'This block handles work that may fail and provides a controlled response when an error occurs.';
  return `This is top-level ${language} code, so it runs as part of the file rather than inside a surrounding function or class.`;
}

function summarize(
  lines: string[],
  language: string,
  understanding?: UnderstandingResponse,
): string {
  const source = lines.join('\n');
  const parts: string[] = [];
  const kinds = new Set(understanding?.syntax.map((node) => node.kind) ?? []);
  const createsCollection = understanding?.symbols.some(
    (symbol) =>
      symbol.kind === 'variable' &&
      ['list', 'array', 'dict', 'set', 'tuple'].some((type) =>
        symbol.inferred_type.toLowerCase().includes(type),
      ),
  );
  if (createsCollection || /(?:=|return)\s*(?:\[[^\]]*\]|\{[^}]*\}|new\s+Array\b)/.test(source))
    parts.push('creates a collection of values');
  if (
    kinds.has('for') ||
    kinds.has('while') ||
    kinds.has('loop') ||
    /\b(?:for|while|foreach)\b/.test(source)
  )
    parts.push('repeats work with a loop');
  if (/\b(?:print|console\.log|System\.out\.println|cout\s*<<)\b/.test(source))
    parts.push('displays results on the screen');
  if (/\b(?:def|function|=>)\b/.test(source)) parts.push('defines reusable behavior in a function');
  if (/\b(?:if|switch)\b/.test(source)) parts.push('makes a decision using a condition');
  if (/\b(?:import|require|#include|using)\b/.test(source))
    parts.push('uses functionality from another module');
  if (parts.length === 0)
    return `This ${language} file contains a small set of statements. Its more specific intent cannot yet be determined confidently from the current code.`;
  return `This program ${joinParts(parts)}. The summary describes the current file and updates whenever its content changes.`;
}

function explainComplexity(
  content: string,
  understanding?: UnderstandingResponse,
): TeachingExplanation['complexity'] {
  if (understanding?.complexity) {
    return {
      time: understanding.complexity.time,
      timeReason: understanding.complexity.reasoning,
      space: understanding.complexity.space,
      spaceReason:
        understanding.complexity.assumptions.length > 0
          ? `${understanding.complexity.reasoning} Assumptions: ${understanding.complexity.assumptions.join('; ')}`
          : understanding.complexity.reasoning,
    };
  }
  const time = understanding?.time_complexity ?? inferComplexity(content);
  const loops = (content.match(/\b(?:for|while|foreach)\b/g) ?? []).length;
  const nested = hasNestedLoops(content);
  const timeReason =
    time === 'O(n^2)'
      ? 'A loop runs inside another loop. If each loop grows with n, the inner work can run about n times for each of n outer iterations.'
      : time === 'O(n)'
        ? 'The dominant loop runs once for each item. With n items, it performs approximately n iterations.'
        : time === 'O(1)'
          ? 'No operation in the current code grows with the input size; it performs a fixed amount of work.'
          : 'Complexity cannot be determined confidently from the current code.';
  const space = understanding?.space_complexity ?? 'O(1)';
  const growingCollection = /(?:append|push|add)\s*\(|\[[^\]]*\bfor\b[^\]]*\]|\.map\s*\(/.test(
    content,
  );
  return {
    time: nested ? 'O(n^2)' : loops > 0 && time === 'O(1)' ? 'O(n)' : time,
    timeReason:
      nested || loops > 0 || time === 'O(1)'
        ? timeReason
        : 'Complexity cannot be determined confidently from the current code.',
    space: growingCollection ? 'O(n)' : space,
    spaceReason: growingCollection
      ? 'The code builds a collection that can grow with the number of input items.'
      : 'The code uses only a small number of additional variables and does not create another structure that clearly grows with the input. Input storage is not counted as auxiliary space.',
  };
}

function parsedBlockTitle(kind: string): string {
  if (kind === 'for' || kind === 'while' || kind === 'loop')
    return kind === 'while' ? 'While loop' : 'For loop';
  if (kind === 'condition') return 'Conditional block';
  if (kind === 'function') return 'Function';
  if (kind === 'class') return 'Class or type';
  return 'Error-handling block';
}

function inferComplexity(content: string): string {
  if (hasNestedLoops(content)) return 'O(n^2)';
  if (/\b(?:for|while|foreach)\b/.test(content)) return 'O(n)';
  return 'O(1)';
}

function hasNestedLoops(content: string): boolean {
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (!/\b(?:for|while|foreach)\b/.test(lines[index] ?? '')) continue;
    const indent = (lines[index] ?? '').length - (lines[index] ?? '').trimStart().length;
    if (
      lines
        .slice(index + 1)
        .some(
          (line) =>
            /\b(?:for|while|foreach)\b/.test(line) &&
            line.length - line.trimStart().length > indent,
        )
    )
      return true;
  }
  return /\b(?:for|while|foreach)\b[^{}]*\{[\s\S]*?\b(?:for|while|foreach)\b/.test(content);
}

function looksIncomplete(content: string, line: string): boolean {
  return (
    hasUnclosedQuote(line) ||
    content.split('(').length !== content.split(')').length ||
    content.split('{').length !== content.split('}').length
  );
}

function looksActivelyIncomplete(line: string): boolean {
  const text = line.trim();
  return (
    /^(?:p|pr|pri|prin|print)(?:\(|$)/.test(text) ||
    /[({[,:.=]$/.test(text) ||
    hasUnclosedQuote(text) ||
    /^(?:if|for|while|def|function|class)\b[^;{}]*$/.test(text)
  );
}

function hasUnclosedQuote(value: string): boolean {
  for (const quote of ['"', "'", '`']) {
    const count = [...value].filter((character) => character === quote).length;
    if (count % 2 === 1) return true;
  }
  return false;
}

function explainExpression(value: string): string {
  const literal = describeLiteral(value);
  return `The value inside the call is ${literal}.`;
}

function describeLiteral(value: string): string {
  const trimmed = value.trim();
  if (/^[-+]?\d+$/.test(trimmed))
    return `the integer value ${trimmed}. An integer is a whole number`;
  if (/^[-+]?(?:\d+\.\d*|\d*\.\d+)$/.test(trimmed))
    return `the floating-point value ${trimmed}. A float represents a number with a decimal part`;
  if (/^(?:true|false|True|False)$/.test(trimmed))
    return `the Boolean value ${trimmed}, which represents true or false`;
  const quoted = quotedValue(trimmed);
  if (quoted !== undefined)
    return `the string ${trimmed}. A string is text enclosed in quotation marks`;
  if (/^\[.*\]$/.test(trimmed)) return `a list or array. It stores several values in order`;
  return `the result of the expression ${trimmed || 'you are still writing'}`;
}

function quotedValue(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length >= 2 &&
    ['"', "'", '`'].includes(trimmed[0] ?? '') &&
    trimmed.at(-1) === trimmed[0]
    ? trimmed.slice(1, -1)
    : undefined;
}

function analyzerFor(language: string): LanguageAnalyzer {
  const normalized = language.toLowerCase();
  return (
    LANGUAGE_ANALYZERS.find((analyzer) => analyzer.ids.includes(normalized)) ?? GENERIC_ANALYZER
  );
}

function explainLoopHeader(code: string): string {
  const indexed = /range\s*\(\s*len\s*\(([^)]+)\)\s*\)/.exec(code);
  return indexed?.[1]
    ? `range(len(${indexed[1]})) creates one position for each item in ${indexed[1]}.`
    : 'The loop header chooses the values or condition that control each repetition.';
}

function joinParts(parts: string[]): string {
  if (parts.length === 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
