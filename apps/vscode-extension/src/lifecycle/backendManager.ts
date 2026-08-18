import type { SpawnOptions } from 'node:child_process';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { join, resolve } from 'node:path';

import type { HealthResponse } from '@aether/shared-types';

export const REQUIRED_BACKEND_VERSION = '1.11.0';

export class BackendVersionMismatchError extends Error {
  public constructor(
    public readonly actualVersion: string,
    public readonly requiredVersion: string,
  ) {
    super(
      `Aether backend ${actualVersion} is currently running, but this extension requires backend ${requiredVersion}.`,
    );
    this.name = 'BackendVersionMismatchError';
  }
}

export class BackendStartupError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'BackendStartupError';
  }
}

interface BackendProcess {
  readonly exitCode: number | null;
  kill(): boolean;
  once(event: 'exit', listener: () => void): this;
  once(event: 'error', listener: (error: Error) => void): this;
}

export interface BackendManagerDependencies {
  extensionPath: string;
  endpoint: string | (() => string);
  healthCheck?: (endpoint: string, signal?: AbortSignal) => Promise<HealthResponse>;
  log?: (message: string) => void;
  pathExists?: (path: string) => boolean;
  spawnProcess?: (executable: string, args: string[], options: SpawnOptions) => BackendProcess;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

export class BackendManager {
  private ownedProcess?: BackendProcess;
  private startupPromise?: Promise<void>;

  public constructor(private readonly dependencies: BackendManagerDependencies) {}

  public getEndpoint(): string {
    return typeof this.dependencies.endpoint === 'function'
      ? this.dependencies.endpoint()
      : this.dependencies.endpoint;
  }

  public isOwnedByCurrentExtension(): boolean {
    return this.ownedProcess !== undefined && this.ownedProcess.exitCode === null;
  }

  public ensureReady(signal: AbortSignal): Promise<void> {
    if (this.startupPromise) return this.startupPromise;
    const operation = this.ensureReadyInternal(signal);
    this.startupPromise = operation;
    void operation.then(
      () => this.clearStartup(operation),
      () => this.clearStartup(operation),
    );
    return operation;
  }

  public async healthCheck(signal?: AbortSignal): Promise<HealthResponse> {
    return (this.dependencies.healthCheck ?? defaultHealthCheck)(this.getEndpoint(), signal);
  }

  public stopOwnedProcess(): Promise<void> {
    const process = this.ownedProcess;
    this.ownedProcess = undefined;
    if (process?.exitCode === null) process.kill();
    return Promise.resolve();
  }

  public async restart(signal: AbortSignal): Promise<void> {
    await this.stopOwnedProcess();
    await this.ensureReady(signal);
  }

  private async ensureReadyInternal(signal: AbortSignal): Promise<void> {
    this.log('Backend health check');
    try {
      const health = await this.healthCheck(signal);
      this.assertCompatible(health);
      this.log(`Backend version ${health.version}; reusing healthy backend`);
      return;
    } catch (error: unknown) {
      if (error instanceof BackendVersionMismatchError || signal.aborted) throw error;
    }

    const location = this.localBackendLocation();
    if (!location)
      throw new BackendStartupError(
        'Aether could not locate its local backend runtime. Reinstall Aether or configure a reachable backend URL.',
      );
    this.log('Starting owned backend');
    const process = this.spawnBackend(location.python, location.directory);
    let spawnFailure: Error | undefined;
    this.ownedProcess = process;
    process.once('exit', () => {
      if (this.ownedProcess === process) this.ownedProcess = undefined;
    });
    process.once('error', (error) => {
      spawnFailure = error;
      if (this.ownedProcess === process) this.ownedProcess = undefined;
    });

    let lastError: unknown;
    for (let attempt = 0; attempt < 45; attempt += 1) {
      this.throwIfCancelled(signal);
      try {
        const health = await this.healthCheck(signal);
        this.assertCompatible(health);
        this.log(`Backend version ${health.version}; backend is ready`);
        return;
      } catch (error: unknown) {
        if (error instanceof BackendVersionMismatchError) throw error;
        lastError = error;
      }
      await (this.dependencies.wait ?? wait)(1_000, signal);
    }
    if (process.exitCode !== null)
      throw new BackendStartupError(
        'Aether cannot start because the configured backend port is unavailable or already in use by another process. No process was terminated.',
      );
    if (spawnFailure)
      throw new BackendStartupError(
        `Aether could not launch its local backend: ${spawnFailure.message}`,
      );
    throw new BackendStartupError(
      lastError instanceof Error
        ? `Aether backend did not become healthy: ${lastError.message}`
        : 'Aether backend did not become healthy within the startup timeout.',
    );
  }

  private localBackendLocation(): { python: string; directory: string } | undefined {
    const pathExists = this.dependencies.pathExists ?? existsSync;
    const candidates = [
      {
        python: resolve(
          this.dependencies.extensionPath,
          '..',
          '..',
          '.venv',
          'Scripts',
          'python.exe',
        ),
        directory: resolve(this.dependencies.extensionPath, '..', '..', 'services', 'api-backend'),
      },
      {
        python: join(this.dependencies.extensionPath, 'runtime', 'python.exe'),
        directory: join(this.dependencies.extensionPath, 'backend'),
      },
    ];
    return candidates.find(
      (candidate) => pathExists(candidate.python) && pathExists(candidate.directory),
    );
  }

  private spawnBackend(executable: string, directory: string): BackendProcess {
    let endpoint: URL;
    try {
      endpoint = new URL(this.getEndpoint());
    } catch {
      throw new BackendStartupError('The configured Aether backend URL is invalid.');
    }
    if (!['127.0.0.1', 'localhost'].includes(endpoint.hostname))
      throw new BackendStartupError('Aether cannot automatically launch a non-local backend.');
    const port = endpoint.port || (endpoint.protocol === 'https:' ? '443' : '80');
    const spawnProcess =
      this.dependencies.spawnProcess ?? ((command, args, options) => spawn(command, args, options));
    return spawnProcess(
      executable,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', port],
      { cwd: directory, windowsHide: true, stdio: 'ignore' },
    );
  }

  private assertCompatible(health: HealthResponse): void {
    if (health.version !== REQUIRED_BACKEND_VERSION)
      throw new BackendVersionMismatchError(health.version, REQUIRED_BACKEND_VERSION);
  }

  private throwIfCancelled(signal: AbortSignal): void {
    if (signal.aborted) throw new Error('Aether backend startup was cancelled.');
  }

  private log(message: string): void {
    this.dependencies.log?.(`[Aether] ${message}`);
  }

  private clearStartup(operation: Promise<void>): void {
    if (this.startupPromise === operation) this.startupPromise = undefined;
  }
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolveWait, reject) => {
    const timeout = setTimeout(resolveWait, milliseconds);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        reject(new Error('Aether backend startup was cancelled.'));
      },
      { once: true },
    );
  });
}

function defaultHealthCheck(endpoint: string, signal?: AbortSignal): Promise<HealthResponse> {
  return new Promise((resolveHealth, reject) => {
    let url: URL;
    try {
      url = new URL('/health', endpoint);
    } catch {
      reject(new BackendStartupError('The configured Aether backend URL is invalid.'));
      return;
    }
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const request = send(
      url,
      { headers: { Accept: 'application/json' }, method: 'GET', signal, timeout: 3_000 },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          body += chunk;
        });
        response.on('end', () => {
          try {
            const value = JSON.parse(body) as Partial<HealthResponse>;
            if (
              response.statusCode !== 200 ||
              value.schema_version !== '0.1.0' ||
              value.status !== 'ok' ||
              typeof value.service !== 'string' ||
              typeof value.version !== 'string'
            )
              throw new Error('invalid health response');
            resolveHealth(value as HealthResponse);
          } catch {
            reject(new BackendStartupError('Backend returned an invalid health response.'));
          }
        });
      },
    );
    request.on('timeout', () => request.destroy(new Error('health check timed out')));
    request.on('error', (error) => reject(error));
    request.end();
  });
}
