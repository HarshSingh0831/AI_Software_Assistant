export const Commands = {
  ask: 'aether.ask',
  checkHealth: 'aether.checkBackendHealth',
  dashboard: 'aether.openDashboard',
  explainError: 'aether.explainCurrentError',
  learnFeature: 'aether.learnFeature',
  manageConsent: 'aether.manageConsent',
  marketplace: 'aether.discoverExtensions',
  openChat: 'aether.openChat',
  openDetection: 'aether.openDetection',
  openSettings: 'aether.openSettings',
  previewContext: 'aether.previewContext',
  recommendApproach: 'aether.recommendBetterApproach',
  reviewFile: 'aether.reviewActiveFile',
  restart: 'aether.restart',
  start: 'aether.start',
  stop: 'aether.stop',
} as const;

export const SIDEBAR_VIEW_ID = 'aether.sidebar';

export type AssistanceMode = 'ask' | 'explain_error' | 'recommend_approach' | 'learn_feature';
