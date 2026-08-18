export type AetherLifecycleState = 'OFF' | 'STARTING' | 'READY' | 'STOPPING' | 'ERROR';

export interface LifecycleBackend {
  ensureReady(signal: AbortSignal): Promise<void>;
  stopOwnedProcess(): Promise<void>;
}

export interface LifecycleServices {
  start(signal: AbortSignal): Promise<void>;
  stop(): Promise<void>;
  openDashboard(): Promise<void>;
  refreshDetection(): Promise<void>;
}

export interface LifecycleUi {
  setState(state: AetherLifecycleState, message?: string): void;
  reportError(error: Error): Promise<void>;
}

export class AetherLifecycleManager {
  private state: AetherLifecycleState = 'OFF';
  private startPromise?: Promise<void>;
  private startupController?: AbortController;

  public constructor(
    private readonly backend: LifecycleBackend,
    private readonly services: LifecycleServices,
    private readonly ui: LifecycleUi,
  ) {}

  public getState(): AetherLifecycleState {
    return this.state;
  }

  public initialize(): void {
    this.transition('OFF');
  }

  public start(): Promise<void> {
    if (this.state === 'READY') return this.services.openDashboard();
    if (this.startPromise) return this.startPromise;
    const controller = new AbortController();
    this.startupController = controller;
    const operation = this.runStart(controller);
    this.startPromise = operation;
    void operation.then(
      () => this.clearStart(operation, controller),
      () => this.clearStart(operation, controller),
    );
    return operation;
  }

  public async stop(): Promise<void> {
    if (this.state === 'OFF') return;
    if (this.state === 'STARTING') {
      this.startupController?.abort();
      try {
        await this.startPromise;
      } catch {
        // runStart owns error and cancellation state transitions.
      }
      await this.services.stop();
      await this.backend.stopOwnedProcess();
      this.transition('OFF');
      return;
    }
    if (this.state === 'STOPPING') return;
    this.transition('STOPPING');
    await this.services.stop();
    await this.backend.stopOwnedProcess();
    this.transition('OFF');
  }

  public async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  public async dispose(): Promise<void> {
    await this.stop();
  }

  private async runStart(controller: AbortController): Promise<void> {
    this.transition('STARTING');
    try {
      await this.backend.ensureReady(controller.signal);
      this.throwIfCancelled(controller.signal);
      await this.services.start(controller.signal);
      this.throwIfCancelled(controller.signal);
      await this.services.openDashboard();
      await this.services.refreshDetection();
      this.transition('READY');
    } catch (error: unknown) {
      await this.services.stop();
      if (controller.signal.aborted) {
        this.transition('OFF');
        return;
      }
      const normalized = error instanceof Error ? error : new Error('Aether could not start.');
      this.transition('ERROR', normalized.message);
      void this.ui.reportError(normalized);
      throw normalized;
    }
  }

  private throwIfCancelled(signal: AbortSignal): void {
    if (signal.aborted) throw new Error('Aether startup was cancelled.');
  }

  private transition(state: AetherLifecycleState, message?: string): void {
    this.state = state;
    this.ui.setState(state, message);
  }

  private clearStart(operation: Promise<void>, controller: AbortController): void {
    if (this.startPromise === operation) this.startPromise = undefined;
    if (this.startupController === controller) this.startupController = undefined;
  }
}
