import type { AetherLifecycleState } from './aetherLifecycleManager.js';

export interface LifecycleStatusPresentation {
  text: string;
  tooltip: string;
}

export function lifecycleStatusPresentation(
  state: AetherLifecycleState,
  sourceDetectionPermitted: boolean,
  errorMessage?: string,
): LifecycleStatusPresentation {
  if (state === 'READY' && !sourceDetectionPermitted)
    return {
      text: '$(shield) Aether: Consent Required',
      tooltip: 'Aether is ready; source access is off.',
    };
  return {
    OFF: { text: '$(circle-slash) Aether: Off', tooltip: 'Start Aether' },
    STARTING: { text: '$(sync~spin) Aether: Starting', tooltip: 'Aether is starting' },
    READY: { text: '$(check) Aether: Ready', tooltip: 'Open Aether dashboard' },
    STOPPING: { text: '$(sync~spin) Aether: Stopping', tooltip: 'Aether is stopping' },
    ERROR: { text: '$(error) Aether: Error', tooltip: errorMessage ?? 'Retry Aether startup' },
  }[state];
}
