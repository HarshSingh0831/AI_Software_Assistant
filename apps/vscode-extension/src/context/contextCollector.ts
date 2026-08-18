import { createHash } from 'node:crypto';
import { extname } from 'node:path';

import type {
  Consent,
  ContextPacket,
  Diagnostic,
  RequestType,
  WorkspaceSummary,
} from '@aether/shared-types';
import * as vscode from 'vscode';

import { isDeniedPath, redactAndBound } from '../security/privacyFilter.js';
import { SourceAccessPolicy } from '../security/sourceAccessPolicy.js';
import { readSettings } from '../services/settings.js';
import { evaluateCollection } from './collectionPolicy.js';

const MAX_DIAGNOSTICS = 20;
const MAX_TOP_LEVEL_ENTRIES = 30;

export interface ContextCollectionResult {
  packet?: ContextPacket;
  blockedReason?: string;
  redactionCount: number;
  warnings: string[];
}

export async function collectContext(
  requestType: RequestType,
  consent: Consent,
  monitoringEnabled: boolean,
  commandUsageCounts: Record<string, number>,
  maximumCharacters = 4_000,
  fullFile = false,
): Promise<ContextCollectionResult> {
  const permission = evaluateCollection(monitoringEnabled, consent);
  if (!permission.allowed) {
    return {
      blockedReason: permission.reason,
      redactionCount: 0,
      warnings: [],
    };
  }

  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return {
      blockedReason: 'Open a text editor before previewing context.',
      redactionCount: 0,
      warnings: [],
    };
  }

  const relativePath = vscode.workspace.asRelativePath(editor.document.uri, false);
  if (isDeniedPath(relativePath)) {
    return {
      blockedReason: "This file is blocked by Aether's secret-file policy.",
      redactionCount: 0,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  let redactionCount = 0;
  let selection: string | undefined;
  let contentScope = 'metadata_only';
  const sourcePolicy = new SourceAccessPolicy(consent, readSettings());
  const sourceAllowed = fullFile
    ? sourcePolicy.canReadActiveDocument()
    : sourcePolicy.canReadSelection(!editor.selection.isEmpty);
  if (sourceAllowed) {
    const source = fullFile ? editor.document.getText() : editor.document.getText(editor.selection);
    const filtered = redactAndBound(source, maximumCharacters);
    selection = filtered.text || undefined;
    redactionCount += filtered.redactionCount;
    contentScope = fullFile
      ? consent.workspace_parsing
        ? 'local_workspace_parsing'
        : 'full_file_review'
      : 'selection_only';
    if (filtered.truncated) {
      warnings.push('Code content was truncated to the configured context limit.');
    }
  }

  const diagnostics = consent.diagnostics
    ? collectDiagnostics(editor.document.uri, (count) => {
        redactionCount += count;
      })
    : [];
  const packet: ContextPacket = {
    schema_version: '0.1.0',
    request_type: requestType,
    language: editor.document.languageId,
    file_type: extname(relativePath).slice(0, 30),
    file_path: relativePath.slice(0, 500),
    cursor: {
      schema_version: '0.1.0',
      line: editor.selection.active.line,
      character: editor.selection.active.character,
    },
    editor_id: createHash('sha256').update(relativePath).digest('hex').slice(0, 16),
    selection,
    diagnostics,
    workspace_summary: sourcePolicy.canReadWorkspace()
      ? await collectWorkspaceSummary()
      : { schema_version: '0.1.0', frameworks: [], top_level_entries: [] },
    command_usage_counts: consent.command_usage ? commandUsageCounts : {},
    privacy: {
      schema_version: '0.1.0',
      consent,
      monitoring_enabled: true,
      redaction_applied: redactionCount > 0,
      content_scope: contentScope,
    },
  };
  return { packet, redactionCount, warnings };
}

function collectDiagnostics(uri: vscode.Uri, addRedactions: (count: number) => void): Diagnostic[] {
  return vscode.languages
    .getDiagnostics(uri)
    .slice(0, MAX_DIAGNOSTICS)
    .map((diagnostic) => {
      const filtered = redactAndBound(diagnostic.message, 2_000);
      addRedactions(filtered.redactionCount);
      return {
        schema_version: '0.1.0',
        severity: diagnosticSeverity(diagnostic.severity),
        message: filtered.text,
        line: diagnostic.range.start.line,
        source: diagnostic.source?.slice(0, 100),
        code: diagnosticCode(diagnostic.code),
      };
    });
}

function diagnosticCode(
  code: string | number | { value: string | number; target: vscode.Uri } | undefined,
): string | undefined {
  if (typeof code === 'string' || typeof code === 'number') return String(code).slice(0, 100);
  if (code) return String(code.value).slice(0, 100);
  return undefined;
}

async function collectWorkspaceSummary(): Promise<WorkspaceSummary> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) {
    return {
      schema_version: '0.1.0',
      frameworks: [],
      top_level_entries: [],
    };
  }
  let entries: [string, vscode.FileType][];
  try {
    entries = await vscode.workspace.fs.readDirectory(folder.uri);
  } catch {
    entries = [];
  }
  const names = entries
    .map(([name]) => name)
    .filter((name) => !isDeniedPath(name))
    .slice(0, MAX_TOP_LEVEL_ENTRIES);
  return {
    schema_version: '0.1.0',
    name: folder.name,
    frameworks: detectFrameworks(names),
    top_level_entries: names,
  };
}

function detectFrameworks(entries: string[]): string[] {
  const lookup: Record<string, string> = {
    'angular.json': 'angular',
    'next.config.js': 'nextjs',
    'next.config.mjs': 'nextjs',
    'pyproject.toml': 'python',
    'requirements.txt': 'python',
    'vite.config.ts': 'vite',
  };
  return [
    ...new Set(
      entries.flatMap((entry) =>
        lookup[entry.toLowerCase()] ? [lookup[entry.toLowerCase()]] : [],
      ),
    ),
  ];
}

function diagnosticSeverity(severity: vscode.DiagnosticSeverity): string {
  return ['error', 'warning', 'information', 'hint'][severity] ?? 'unknown';
}
