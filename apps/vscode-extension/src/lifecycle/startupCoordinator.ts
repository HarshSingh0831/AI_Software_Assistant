import type { AetherLifecycleManager } from './aetherLifecycleManager.js';

export type StartupBehavior = 'ask' | 'alwaysStart' | 'neverStart';
export type StartupChoice = 'start' | 'no' | 'alwaysStart' | undefined;

export interface StartupPreference {
  get(): StartupBehavior;
  set(value: StartupBehavior): Promise<void>;
}

export interface StartupPrompt {
  ask(): Promise<StartupChoice>;
}

export class StartupCoordinator {
  private initialization?: Promise<void>;

  public constructor(
    private readonly preference: StartupPreference,
    private readonly prompt: StartupPrompt,
    private readonly lifecycle: Pick<AetherLifecycleManager, 'initialize' | 'start'>,
  ) {}

  public initialize(): Promise<void> {
    if (this.initialization) return this.initialization;
    this.lifecycle.initialize();
    this.initialization = this.evaluatePreference();
    return this.initialization;
  }

  private async evaluatePreference(): Promise<void> {
    const behavior = this.preference.get();
    if (behavior === 'neverStart') return;
    if (behavior === 'alwaysStart') {
      await this.lifecycle.start();
      return;
    }
    const choice = await this.prompt.ask();
    if (choice === 'alwaysStart') {
      await this.preference.set('alwaysStart');
      await this.lifecycle.start();
    } else if (choice === 'start') {
      await this.lifecycle.start();
    }
  }
}
