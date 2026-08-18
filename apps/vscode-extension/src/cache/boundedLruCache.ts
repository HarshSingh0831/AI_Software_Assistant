export class BoundedLruCache<K, V> {
  private readonly values = new Map<K, { value: V; bytes: number }>();
  private totalBytes = 0;

  public constructor(
    private readonly maxEntries: number,
    private readonly maxBytes: number,
    private readonly sizeOf: (value: V) => number = (value) =>
      new TextEncoder().encode(JSON.stringify(value)).byteLength,
  ) {}

  public get size(): number {
    return this.values.size;
  }

  public get bytes(): number {
    return this.totalBytes;
  }

  public get(key: K): V | undefined {
    const entry = this.values.get(key);
    if (!entry) return undefined;
    this.values.delete(key);
    this.values.set(key, entry);
    return entry.value;
  }

  public set(key: K, value: V): void {
    const previous = this.values.get(key);
    if (previous) this.totalBytes -= previous.bytes;
    this.values.delete(key);
    const bytes = Math.max(0, this.sizeOf(value));
    if (bytes > this.maxBytes) return;
    this.values.set(key, { value, bytes });
    this.totalBytes += bytes;
    while (this.values.size > this.maxEntries || this.totalBytes > this.maxBytes) {
      const oldest = this.values.keys().next().value;
      if (oldest === undefined) break;
      const removed = this.values.get(oldest);
      this.values.delete(oldest);
      this.totalBytes -= removed?.bytes ?? 0;
    }
  }

  public clear(): void {
    this.values.clear();
    this.totalBytes = 0;
  }
}
