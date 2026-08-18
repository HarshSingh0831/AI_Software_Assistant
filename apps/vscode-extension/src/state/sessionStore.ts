import { randomUUID } from 'node:crypto';

import * as vscode from 'vscode';

const SESSION_KEY = 'aether.anonymousSessionId';

export function getOrCreateSessionId(globalState: vscode.Memento): string {
  const existing = globalState.get<string>(SESSION_KEY);
  if (existing) {
    return existing;
  }

  const sessionId = randomUUID();
  void globalState.update(SESSION_KEY, sessionId);
  return sessionId;
}
