import type {
  AdaptiveTutorial,
  AssistanceResponse,
  ClassificationRequest,
  ClassificationResponse,
  ContextPacket,
  ContextValidationResponse,
  HealthResponse,
  DashboardResponse,
  KnowledgeSearchResponse,
  MarketplaceSearchResponse,
  ProgramEvidence,
  OfficialDocumentationRecord,
  OllamaAnalysisResponse,
  OllamaAnalysisTask,
  SkillLevel,
  TutorialProgressResponse,
  UnderstandingResponse,
  WorkspaceGraphResponse,
  SessionRequest,
  SessionResponse,
} from '@aether/shared-types';

const HEALTH_TIMEOUT_MS = 3_000;
const SESSION_TIMEOUT_MS = 5_000;
const RETRY_DELAY_MS = 200;

export class AetherApiError extends Error {
  public constructor(
    public readonly code: string,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'AetherApiError';
  }
}

export async function getBackendHealth(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<HealthResponse> {
  const payload = await requestJson(
    `${normalizeBaseUrl(baseUrl)}/health`,
    { headers: { Accept: 'application/json' }, method: 'GET' },
    HEALTH_TIMEOUT_MS,
    signal,
    1,
  );
  if (!isHealthResponse(payload)) {
    throw new AetherApiError('INVALID_HEALTH_RESPONSE', 'Backend returned an invalid response.');
  }
  return payload;
}

export async function createSession(
  baseUrl: string,
  request: SessionRequest,
  signal?: AbortSignal,
): Promise<SessionResponse> {
  const payload = await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/sessions`,
    {
      body: JSON.stringify(request),
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Idempotency-Key': request.session_id,
      },
      method: 'POST',
    },
    SESSION_TIMEOUT_MS,
    signal,
    1,
  );
  if (!isSessionResponse(payload, request.session_id)) {
    throw new AetherApiError('INVALID_SESSION_RESPONSE', 'Backend returned an invalid session.');
  }
  return payload;
}

export async function validateContext(
  baseUrl: string,
  packet: ContextPacket,
  signal?: AbortSignal,
): Promise<ContextValidationResponse> {
  const payload = await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/context/validate`,
    {
      body: JSON.stringify(packet),
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      method: 'POST',
    },
    SESSION_TIMEOUT_MS,
    signal,
    0,
  );
  if (!isContextValidationResponse(payload)) {
    throw new AetherApiError(
      'INVALID_CONTEXT_VALIDATION',
      'Backend returned an invalid context validation.',
    );
  }
  return payload;
}

export async function classifyContext(
  baseUrl: string,
  request: ClassificationRequest,
  signal?: AbortSignal,
): Promise<ClassificationResponse> {
  const payload = await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/context/classify`,
    {
      body: JSON.stringify(request),
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      method: 'POST',
    },
    SESSION_TIMEOUT_MS,
    signal,
    0,
  );
  if (!isClassificationResponse(payload)) {
    throw new AetherApiError(
      'INVALID_CLASSIFICATION',
      'Backend returned an invalid routing decision.',
    );
  }
  return payload;
}

export async function generateTutorial(
  baseUrl: string,
  topic: string,
  skillLevel: SkillLevel,
): Promise<AdaptiveTutorial> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/tutorials/generate`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', topic, skill_level: skillLevel }),
    },
    SESSION_TIMEOUT_MS,
    undefined,
    0,
  )) as AdaptiveTutorial;
}

export async function saveTutorialProgress(
  baseUrl: string,
  sessionId: string,
  tutorialId: string,
  step: number,
  completed: boolean,
  quizOptionId?: string,
): Promise<TutorialProgressResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/tutorials/progress`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema_version: '0.1.0',
        session_id: sessionId,
        tutorial_id: tutorialId,
        step,
        completed,
        quiz_option_id: quizOptionId,
      }),
    },
    SESSION_TIMEOUT_MS,
    undefined,
    0,
  )) as TutorialProgressResponse;
}

export async function getDashboard(baseUrl: string, sessionId: string): Promise<DashboardResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/dashboard/summary?session_id=${encodeURIComponent(sessionId)}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    SESSION_TIMEOUT_MS,
    undefined,
    0,
  )) as DashboardResponse;
}

export async function requestAssistance(
  baseUrl: string,
  mode: 'error' | 'feature' | 'code' | 'algorithm',
  context: ContextPacket,
  question?: string,
): Promise<AssistanceResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/assist/${mode}`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', context, question }),
    },
    15_000,
    undefined,
    0,
  )) as AssistanceResponse;
}

export async function searchKnowledge(
  baseUrl: string,
  query: string,
): Promise<KnowledgeSearchResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/knowledge/search`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', query, top_k: 5 }),
    },
    15_000,
    undefined,
    0,
  )) as KnowledgeSearchResponse;
}

export async function ollamaChat(
  baseUrl: string,
  question: string,
  model: string,
  context?: ContextPacket,
  task: OllamaAnalysisTask = 'manual_file_review',
  signal?: AbortSignal,
  evidence: ProgramEvidence[] = [],
): Promise<OllamaAnalysisResponse> {
  const timeout =
    task === 'automatic_review' ? 120_000 : task === 'workspace_review' ? 600_000 : 300_000;
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/ollama/chat`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', question, model, context, task, evidence }),
    },
    timeout,
    signal,
    0,
  )) as OllamaAnalysisResponse;
}

export async function analyzeProgram(
  baseUrl: string,
  request: {
    file: string;
    language: string;
    content: string;
    document_version: number;
    diagnostics: Array<Record<string, unknown>>;
    project_context?: Record<string, unknown>;
    runtime_evidence?: Array<Record<string, unknown>>;
    test_evidence?: Array<Record<string, unknown>>;
  },
  signal?: AbortSignal,
): Promise<UnderstandingResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/understanding/analyze`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', ...request }),
    },
    10_000,
    signal,
    0,
  )) as UnderstandingResponse;
}

export async function indexWorkspaceFile(
  baseUrl: string,
  request: {
    workspace_id: string;
    file: string;
    language: string;
    content: string;
    document_version: number;
    project_context?: Record<string, unknown>;
  },
  signal?: AbortSignal,
): Promise<{ status: string; changed: boolean; analysis?: UnderstandingResponse }> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/workspace-index/files`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', ...request }),
    },
    15_000,
    signal,
    0,
  )) as { status: string; changed: boolean; analysis?: UnderstandingResponse };
}

export async function deleteWorkspaceFile(
  baseUrl: string,
  workspaceId: string,
  file: string,
): Promise<void> {
  await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/workspace-index/files/delete`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema_version: '0.1.0', workspace_id: workspaceId, file }),
    },
    10_000,
    undefined,
    0,
  );
}

export async function getWorkspaceGraph(
  baseUrl: string,
  workspaceId: string,
): Promise<WorkspaceGraphResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/workspace-index/${encodeURIComponent(workspaceId)}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    15_000,
    undefined,
    0,
  )) as WorkspaceGraphResponse;
}

export async function retrieveOfficialDocumentation(
  baseUrl: string,
  language: string,
  topic: string,
): Promise<OfficialDocumentationRecord> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/documentation/official`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema_version: '0.1.0',
        language,
        topic,
        external_retrieval_permitted: true,
      }),
    },
    20_000,
    undefined,
    0,
  )) as OfficialDocumentationRecord;
}

export async function searchMarketplace(
  baseUrl: string,
  query: string,
  language: string | undefined,
  projectType: string | undefined,
  vscodeVersion: string,
  page = 1,
): Promise<MarketplaceSearchResponse> {
  return (await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/marketplace/search`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema_version: '0.1.0',
        query,
        language,
        project_type: projectType,
        vscode_version: vscodeVersion,
        page,
        page_size: 20,
      }),
    },
    15_000,
    undefined,
    0,
  )) as MarketplaceSearchResponse;
}

export async function recordRecommendation(
  baseUrl: string,
  sessionId: string,
  recommendation: {
    id: string;
    type: string;
    title: string;
    summary: string;
  },
  action: 'accepted' | 'dismissed',
): Promise<void> {
  await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/recommendations/interaction`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema_version: '0.1.0',
        session_id: sessionId,
        recommendation_id: recommendation.id,
        recommendation_type: recommendation.type,
        title: recommendation.title,
        summary: recommendation.summary,
        action,
        topic: recommendation.type,
        estimated_actions_saved: action === 'accepted' ? 2 : 0,
      }),
    },
    SESSION_TIMEOUT_MS,
    undefined,
    0,
  );
}

export async function clearUserData(baseUrl: string, sessionId: string): Promise<void> {
  await requestJson(
    `${normalizeBaseUrl(baseUrl)}/api/v1/user/data?session_id=${encodeURIComponent(sessionId)}`,
    { method: 'DELETE', headers: { Accept: 'application/json' } },
    SESSION_TIMEOUT_MS,
    undefined,
    0,
  );
}

async function requestJson(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  signal: AbortSignal | undefined,
  retries: number,
): Promise<unknown> {
  let attempt = 0;
  while (true) {
    try {
      return await fetchJsonAttempt(url, options, timeoutMs, signal);
    } catch (error: unknown) {
      if (error instanceof AetherApiError && (!error.retryable || attempt >= retries)) {
        throw error;
      }
      if (attempt >= retries) {
        throw normalizeNetworkError(error);
      }
      attempt += 1;
      await delay(RETRY_DELAY_MS * attempt, signal);
    }
  }
}

async function fetchJsonAttempt(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<unknown> {
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), timeoutMs);
  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const headers = new Headers(options.headers);
    headers.set('X-Correlation-ID', globalThis.crypto.randomUUID());
    const response = await fetch(url, { ...options, headers, signal: combinedSignal });
    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      throw new AetherApiError(
        'BACKEND_UNHEALTHY',
        `Backend returned HTTP ${response.status}.`,
        retryable,
      );
    }
    return (await response.json()) as unknown;
  } catch (error: unknown) {
    if (error instanceof AetherApiError) {
      throw error;
    }
    if (signal?.aborted) {
      throw new AetherApiError('REQUEST_CANCELLED', 'The request was cancelled.', false);
    }
    throw normalizeNetworkError(error);
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeNetworkError(error: unknown): AetherApiError {
  if (error instanceof Error && error.name === 'AbortError') {
    return new AetherApiError('BACKEND_TIMEOUT', 'The Aether backend request timed out.', true);
  }
  return new AetherApiError(
    'BACKEND_OFFLINE',
    'Aether could not reach the configured backend.',
    true,
  );
}

function delay(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        reject(new AetherApiError('REQUEST_CANCELLED', 'The request was cancelled.', false));
      },
      { once: true },
    );
  });
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/$/, '');
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.status === 'ok' &&
    typeof candidate.service === 'string' &&
    typeof candidate.version === 'string' &&
    candidate.schema_version === '0.1.0'
  );
}

function isSessionResponse(value: unknown, expectedSessionId: string): value is SessionResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const capabilities = candidate.capabilities;
  return (
    candidate.schema_version === '0.1.0' &&
    candidate.session_id === expectedSessionId &&
    Array.isArray(candidate.recommendations) &&
    typeof capabilities === 'object' &&
    capabilities !== null &&
    (capabilities as Record<string, unknown>).monitoring_enabled === false &&
    (capabilities as Record<string, unknown>).mock_assistance === true
  );
}

function isContextValidationResponse(value: unknown): value is ContextValidationResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.schema_version === '0.1.0' &&
    candidate.accepted === true &&
    typeof candidate.packet === 'object' &&
    candidate.packet !== null &&
    typeof candidate.redaction_count === 'number' &&
    Array.isArray(candidate.warnings)
  );
}

function isClassificationResponse(value: unknown): value is ClassificationResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.schema_version === '0.1.0' &&
    typeof candidate.intent === 'string' &&
    ['clarification', 'rag', 'analysis', 'tutorial'].includes(String(candidate.route)) &&
    typeof candidate.confidence === 'number' &&
    typeof candidate.context_budget === 'number' &&
    Array.isArray(candidate.reasons)
  );
}
