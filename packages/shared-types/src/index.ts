export const SCHEMA_VERSION = '0.1.0' as const;

export interface VersionedContract {
  schema_version: typeof SCHEMA_VERSION;
}

export interface HealthResponse extends VersionedContract {
  status: 'ok';
  service: string;
  version: string;
}

export type AiProvider = 'disabled' | 'ollama' | 'openai-compatible';
export type PrivacyMode = 'local-only' | 'ask-before-cloud';
export type SuggestionFrequency = 'quiet' | 'balanced' | 'proactive';

export interface SessionRequest extends VersionedContract {
  session_id: string;
  client: 'vscode';
  client_version: string;
  ai_provider: AiProvider;
  privacy_mode: PrivacyMode;
}

export interface SessionCapabilities extends VersionedContract {
  commands: string[];
  monitoring_enabled: false;
  mock_assistance: true;
}

export interface MockRecommendation extends VersionedContract {
  id: string;
  type: RecommendationType;
  title: string;
  summary: string;
  why: string;
}

export interface SessionResponse extends VersionedContract {
  session_id: string;
  capabilities: SessionCapabilities;
  recommendations: MockRecommendation[];
}

export interface Consent extends VersionedContract {
  diagnostics: boolean;
  selected_code: boolean;
  command_usage: boolean;
  learning_analytics: boolean;
  cloud_processing: boolean;
  workspace_parsing?: boolean;
  runtime_inspection?: boolean;
  tracing?: boolean;
  test_execution?: boolean;
  external_documentation?: boolean;
}

export type EvidenceCategory =
  | 'static'
  | 'runtime'
  | 'diagnostic'
  | 'test'
  | 'documentation'
  | 'schema'
  | 'user-context'
  | 'model-inference';
export interface ProgramEvidence extends VersionedContract {
  evidence_id: string;
  source: string;
  category: EvidenceCategory;
  file?: string;
  line?: number;
  claim: string;
  value?: unknown;
  value_type: string;
  confidence: number;
  timestamp: string;
  sensitivity: string;
  authority: number;
}
export interface ProgramSyntaxNode extends VersionedContract {
  kind: string;
  line: number;
  end_line?: number;
  name?: string;
  text: string;
  complete: boolean;
}
export interface ProgramSymbol extends VersionedContract {
  name: string;
  kind: string;
  line: number;
  inferred_type: string;
  static_value?: unknown;
  value_known: boolean;
  definitions: number[];
  references: number[];
  assignment_history: unknown[];
  business_meaning?: string;
}
export interface ProgramRelationship extends VersionedContract {
  kind: string;
  source: string;
  target: string;
  line?: number;
}
export interface ProgramRecommendation extends VersionedContract {
  message: string;
  evidence_ids: string[];
  confidence: number;
  producer: string;
  assumption: boolean;
}
export interface UnderstandingResponse extends VersionedContract {
  file: string;
  language: string;
  content_hash: string;
  document_version: number;
  parser: string;
  incomplete: boolean;
  cached: boolean;
  syntax: ProgramSyntaxNode[];
  symbols: ProgramSymbol[];
  relationships: ProgramRelationship[];
  documentation: Array<
    VersionedContract & {
      title: string;
      source: string;
      url?: string;
      excerpt: string;
      evidence_id: string;
    }
  >;
  evidence: ProgramEvidence[];
  recommendations: ProgramRecommendation[];
  conflicts: Array<
    VersionedContract & { claim: string; evidence_ids: string[]; resolution: string }
  >;
  time_complexity: string;
  space_complexity: string;
  complexity: {
    schema_version: typeof SCHEMA_VERSION;
    time: string;
    space: string;
    confidence: 'high' | 'medium' | 'low' | 'unknown';
    reasoning: string;
    assumptions: string[];
  };
  model_provenance: string[];
  permissions_required: string[];
}
export interface WorkspaceGraphResponse extends VersionedContract {
  workspace_id: string;
  files: Array<Record<string, unknown>>;
  symbols: ProgramSymbol[];
  relationships: ProgramRelationship[];
  evidence: ProgramEvidence[];
}
export interface OfficialDocumentationRecord extends VersionedContract {
  document_id: string;
  title: string;
  url: string;
  version?: string;
  passage: string;
  retrieved_at: string;
  content_hash: string;
  version_mismatch: boolean;
}

export interface Privacy extends VersionedContract {
  consent: Consent;
  monitoring_enabled: boolean;
  redaction_applied: boolean;
  content_scope: string;
}

export type RequestType =
  | 'explain_error'
  | 'improve_code'
  | 'analyze_algorithm'
  | 'recommend_feature'
  | 'start_tutorial'
  | 'general_question';

export interface Diagnostic extends VersionedContract {
  severity: string;
  message: string;
  line?: number;
  source?: string;
  code?: string;
}

export interface CursorPosition extends VersionedContract {
  line: number;
  character: number;
}

export interface WorkspaceSummary extends VersionedContract {
  name?: string;
  frameworks: string[];
  top_level_entries: string[];
}

export interface ContextPacket extends VersionedContract {
  request_type: RequestType;
  language: string;
  file_type: string;
  file_path?: string;
  cursor?: CursorPosition;
  editor_id: string;
  selection?: string;
  diagnostics: Diagnostic[];
  workspace_summary: WorkspaceSummary;
  command_usage_counts: Record<string, number>;
  privacy: Privacy;
}

export interface ContextValidationResponse extends VersionedContract {
  accepted: true;
  packet: ContextPacket;
  redaction_count: number;
  warnings: string[];
}

export type SkillLevel = 'beginner' | 'intermediate' | 'advanced';
export type AssistanceRoute = 'clarification' | 'rag' | 'analysis' | 'tutorial';

export interface ClassificationRequest extends VersionedContract {
  context: ContextPacket;
  user_question?: string;
  skill_level: SkillLevel;
}

export interface ClassificationResponse extends VersionedContract {
  intent: RequestType;
  route: AssistanceRoute;
  confidence: number;
  project_type: string;
  frameworks: string[];
  grouped_diagnostics: Diagnostic[];
  context_characters: number;
  context_budget: number;
  response_mode: string;
  clarification_question?: string;
  reasons: string[];
}

export type RecommendationType = 'error' | 'feature' | 'code' | 'algorithm';

export interface Recommendation extends VersionedContract {
  type: RecommendationType;
  title: string;
  summary: string;
  confidence: number;
  requires_user_approval: boolean;
  sources: string[];
}

export interface TutorialStep extends VersionedContract {
  order: number;
  title: string;
  instruction: string;
  expected_result: string;
}

export interface Tutorial extends VersionedContract {
  id: string;
  title: string;
  learning_objective: string;
  steps: TutorialStep[];
}

export interface AnalyticsSummary extends VersionedContract {
  skill_level: string;
  recommendations_accepted: number;
  recommendations_rejected: number;
  recommendations_dismissed: number;
  tutorials_completed: number;
  average_quiz_score: number;
  estimated_actions_saved: number;
  features_learned: string[];
  repeated_error_categories: string[];
  weak_areas: string[];
  strong_areas: string[];
  weekly_summary: string;
  metric_explanations: Record<string, string>;
}

export interface QuizOption extends VersionedContract {
  id: string;
  label: string;
}
export interface TutorialQuiz extends VersionedContract {
  question: string;
  options: QuizOption[];
  correct_option_id: string;
  explanation: string;
}
export interface AdaptiveTutorialStep extends TutorialStep {
  try_it_action: string;
}
export interface AdaptiveTutorial extends VersionedContract {
  id: string;
  title: string;
  learning_objective: string;
  why_it_matters: string;
  skill_level: string;
  steps: AdaptiveTutorialStep[];
  quiz: TutorialQuiz;
  next_recommendation: string;
  voice_text?: string;
  sources: Array<{ schema_version: typeof SCHEMA_VERSION; title: string; url: string }>;
}
export interface TutorialProgressResponse extends VersionedContract {
  tutorial_id: string;
  current_step: number;
  completed: boolean;
  quiz_score?: number;
}
export interface DashboardResponse extends VersionedContract {
  summary: AnalyticsSummary;
  generated_at: string;
}
export interface Citation extends VersionedContract {
  title: string;
  url: string;
  chunk_id: string;
}
export interface AssistanceResponse extends VersionedContract {
  mode: RecommendationType;
  title: string;
  summary: string;
  explanation: string[];
  confidence: number;
  reliable: boolean;
  requires_user_approval: boolean;
  assumptions: string[];
  tradeoffs: string[];
  verification_steps: string[];
  citations: Citation[];
  fallback_message?: string;
  current_complexity?: string;
  recommended_complexity?: string;
  current_space_complexity?: string;
  recommended_space_complexity?: string;
  suggested_code?: string;
}
export interface KnowledgeSearchResponse extends VersionedContract {
  query: string;
  reliable: boolean;
  confidence: number;
  evidence: unknown[];
  citations: Citation[];
  fallback_message?: string;
}
export type OllamaAnalysisTask = 'automatic_review' | 'manual_file_review' | 'workspace_review';
export interface ModelFinding extends VersionedContract {
  claim: string;
  evidence_ids: string[];
  kind: 'fact' | 'inference' | 'assumption';
  confidence: number;
  producer: string;
}
export interface OllamaAnalysisResponse extends VersionedContract {
  observed_facts: ModelFinding[];
  inferred_intent: string;
  findings: ModelFinding[];
  time_complexity: string;
  space_complexity: string;
  assumptions: string[];
  recommendations: string[];
  confidence: number;
  model: string;
  requested_model: string;
  provider: 'ollama';
  local: boolean;
  task: OllamaAnalysisTask;
  output_token_limit: number;
  content_hash: string;
  cached: boolean;
  fallback_used: boolean;
}
export interface MarketplaceExtension extends VersionedContract {
  extension_id: string;
  name: string;
  display_name: string;
  publisher: string;
  publisher_display_name: string;
  description: string;
  version: string;
  last_updated: string;
  installs: number;
  downloads: number;
  average_rating?: number;
  rating_count: number;
  pricing: string;
  engine?: string;
  compatible?: boolean;
  categories: string[];
  tags: string[];
  features_url: string;
  changelog_url: string;
  marketplace_url: string;
  trust: {
    schema_version: typeof SCHEMA_VERSION;
    level: string;
    publisher_verified: boolean;
    domain_verified: boolean;
    marketplace_validated: boolean;
    warnings: string[];
  };
  recommendation_reasons: string[];
}
export interface MarketplaceSearchResponse extends VersionedContract {
  query: string;
  page: number;
  page_size: number;
  total_count: number;
  results: MarketplaceExtension[];
  live: boolean;
  source: string;
  notice: string;
}
