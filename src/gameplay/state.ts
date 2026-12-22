export interface State { enter?(): void; update?(dt: number, t: number): void; exit?(): void }
/** Small state machine for characters and bosses. */
export class StateMachine<N extends string> {
  current: N | null = null;
  /** Seconds spent in the current state. */
  t = 0;
  constructor(private states: Record<N, State>) {}
  go(name: N, restart = false) {
    if (name === this.current && !restart) return;
    if (this.current) this.states[this.current].exit?.();
    this.current = name; this.t = 0;
    this.states[name].enter?.();
  }
  update(dt: number) { if (this.current) { this.t += dt; this.states[this.current].update?.(dt, this.t); } }
}
