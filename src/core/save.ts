/** Save slots in the browser's local storage, one namespace per game. */
export class SaveStore {
  constructor(private ns: string, private version = 1,
    /** Upgrade data written by an older version of your game. Return null to discard it. */
    private migrate: (data: unknown, from: number) => unknown = (d) => d) {}

  set(slot: string, data: unknown): boolean {
    try {
      localStorage.setItem(`kaze:${this.ns}:${slot}`, JSON.stringify({ v: this.version, at: Date.now(), data }));
      return true;
    } catch { return false; } // storage full or blocked (private browsing)
  }
  get<T>(slot: string): T | null { return (this.read(slot)?.data as T) ?? null; }
  /** When a slot was written, or null if it is empty. */
  time(slot: string): Date | null { const r = this.read(slot); return r ? new Date(r.at) : null; }
  delete(slot: string) { try { localStorage.removeItem(`kaze:${this.ns}:${slot}`); } catch { /* storage blocked */ } }

  private read(slot: string): { at: number; data: unknown } | null {
    try {
      const raw = JSON.parse(localStorage.getItem(`kaze:${this.ns}:${slot}`) ?? 'null');
      if (!raw) return null;
      const data = raw.v === this.version ? raw.data : this.migrate(raw.data, raw.v);
      return data == null ? null : { at: raw.at, data };
    } catch { return null; }
  }
}
