import { redactAndBound } from '../security/privacyFilter.js';
import type { CollectedEvidence } from './runtimeInspector.js';

export function extractRuntimeEvidence(
  message: unknown,
  sessionType: string,
  started: number,
  tracing: boolean,
): CollectedEvidence[] {
  if (typeof message !== 'object' || message === null) return [];
  const packet = message as Record<string, unknown>;
  const body =
    typeof packet.body === 'object' && packet.body ? (packet.body as Record<string, unknown>) : {};
  const event = textOf(packet.event),
    command = textOf(packet.command),
    output: CollectedEvidence[] = [];
  const add = (claim: string, raw: string, type: string, line?: number) =>
    output.push({
      source: `VS Code debugger:${sessionType}`,
      claim,
      value: redactAndBound(raw, 2_000).text,
      type,
      confidence: 0.95,
      line,
    });
  if (event === 'stopped') add('Debugger stopped', textOf(body.reason, 'unknown'), 'event');
  if (event === 'exception')
    add('Runtime exception', textOf(body.description ?? body.text, 'exception'), 'exception');
  if (command === 'stackTrace' && Array.isArray(body.stackFrames))
    for (const raw of body.stackFrames.slice(0, 50))
      if (typeof raw === 'object' && raw) {
        const frame = raw as Record<string, unknown>;
        add(
          'Observed stack frame',
          `${textOf(frame.name, 'frame')} at line ${textOf(frame.line, '?')}`,
          'stack-frame',
          Number(frame.line) || undefined,
        );
      }
  if (command === 'variables' && Array.isArray(body.variables))
    for (const raw of body.variables.slice(0, 100))
      if (typeof raw === 'object' && raw) {
        const variable = raw as Record<string, unknown>;
        add(
          `Runtime value for ${textOf(variable.name, 'variable')}`,
          textOf(variable.value, 'unknown'),
          textOf(variable.type, 'unknown'),
        );
      }
  if (tracing && (event === 'terminated' || event === 'exited'))
    add('Debug session elapsed time', `${Date.now() - started} ms`, 'timing');
  return output;
}

function textOf(value: unknown, fallback = ''): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : fallback;
}
