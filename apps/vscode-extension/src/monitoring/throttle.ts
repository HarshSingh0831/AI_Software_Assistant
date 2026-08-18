export class Throttle {
  private lastRun = 0;
  private pending?: NodeJS.Timeout;

  public constructor(private readonly intervalMs: number) {}

  public run(callback: () => void): void {
    const remaining = this.intervalMs - (Date.now() - this.lastRun);
    if (remaining <= 0) {
      this.lastRun = Date.now();
      callback();
      return;
    }
    if (this.pending) {
      return;
    }
    this.pending = setTimeout(() => {
      this.pending = undefined;
      this.lastRun = Date.now();
      callback();
    }, remaining);
  }

  public dispose(): void {
    if (this.pending) {
      clearTimeout(this.pending);
      this.pending = undefined;
    }
  }
}
