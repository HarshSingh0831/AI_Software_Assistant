import type {
  AiProvider,
  PrivacyMode,
  SessionRequest,
  SkillLevel,
  SuggestionFrequency,
} from '@aether/shared-types';
import * as vscode from 'vscode';
import type { StartupBehavior } from '../lifecycle/startupCoordinator.js';

export interface AetherSettings {
  aiProvider: AiProvider;
  backendUrl: string;
  monitoringEnabled: boolean;
  maxContextCharacters: number;
  ollamaModel: string;
  privacyMode: PrivacyMode;
  suggestionFrequency: SuggestionFrequency;
  skillLevel: SkillLevel;
  startupBehavior: StartupBehavior;
}

export function readSettings(): AetherSettings {
  const configuration = vscode.workspace.getConfiguration('aether');
  return {
    aiProvider: configuration.get<AiProvider>('aiProvider', 'ollama'),
    backendUrl: configuration.get<string>('backendUrl', 'http://127.0.0.1:8765'),
    monitoringEnabled: configuration.get<boolean>('monitoring.enabled', false),
    maxContextCharacters: configuration.get<number>('context.maxCharacters', 50_000),
    ollamaModel: configuration.get<string>('ollama.model', 'qwen2.5-coder:3b'),
    privacyMode: configuration.get<PrivacyMode>('privacyMode', 'local-only'),
    suggestionFrequency: configuration.get<SuggestionFrequency>('suggestionFrequency', 'balanced'),
    skillLevel: configuration.get<SkillLevel>('skillLevel', 'beginner'),
    startupBehavior: configuration.get<StartupBehavior>('startupBehavior', 'ask'),
  };
}

export function toSessionRequest(settings: AetherSettings, sessionId: string): SessionRequest {
  return {
    schema_version: '0.1.0',
    session_id: sessionId,
    client: 'vscode',
    client_version: '1.11.0',
    ai_provider: settings.aiProvider,
    privacy_mode: settings.privacyMode,
  };
}
