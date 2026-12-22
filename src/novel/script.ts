export type Value = number | string | boolean;
export type Vars = Record<string, Value>;

export type Op =
  | { op: 'say'; who: string | null; mood?: string; text: string }
  | { op: 'choice'; options: { text: string; to: string; when?: string }[] }
  | { op: 'jump'; to: string; when?: string }
  | { op: 'set'; name: string; how: '=' | '+=' | '-='; value: string }
  | { op: 'show'; who: string; mood?: string; at?: string }
  | { op: 'hide'; who: string }
  | { op: 'bg' | 'music' | 'weather' | 'sfx'; name: string }
  | { op: 'wait'; seconds: number }
  | { op: 'event'; name: string; args: string[] }
  | { op: 'end' };
export interface Script { ops: (Op & { line: number })[]; labels: Record<string, number> }

/** Turn story text into instructions. Mistakes are reported with their line number. The format is described in docs/GUIDE.md. */
export function parseScript(src: string): Script {
  const ops: Script['ops'] = [], labels: Script['labels'] = {}, lines = src.split(/\r?\n/);
  const refs: { to: string; line: number }[] = [];
  let choice: Extract<Op, { op: 'choice' }> | null = null;
  const bad = (n: number, why: string): never => { throw new Error(`Story line ${n}: ${why}`); };
  const check = (cond: string, n: number) => { try { evaluate(cond, {}); } catch (e) { bad(n, (e as Error).message); } return cond; };
  lines.forEach((rawLine, i) => {
    const line = i + 1, text = rawLine.trim();
    if (!text || text.startsWith('#')) return;
    const add = (o: Op) => { ops.push({ ...o, line }); };
    if (choice && /^\s/.test(rawLine)) {
      const m = /^(.*?)\s*->\s*(\w+)(?:\s+if\s+(.+))?$/.exec(text) ?? bad(line, 'a choice looks like "Text -> label"');
      choice.options.push({ text: m[1], to: m[2], ...(m[3] ? { when: check(m[3], line) } : {}) }); refs.push({ to: m[2], line });
      return;
    }
    if (choice && !choice.options.length) bad(line - 1, 'this choice has no options (indent them below it)');
    choice = null;
    if (text.startsWith('>')) { add({ op: 'say', who: null, text: text.slice(1).trim() }); return; }
    const say = /^(\w+)(?:\s*\((\w+)\))?\s*:\s*(.+)$/.exec(text);
    if (say) { add({ op: 'say', who: say[1], mood: say[2], text: say[3] }); return; }
    const [cmd, ...a] = text.split(/\s+/), rest = text.slice(cmd.length).trim();
    const need = (what: string) => a[0] ?? bad(line, `"${cmd}" needs ${what}`);
    switch (cmd) {
      case 'label': { const n = need('a name'); if (n in labels) bad(line, `label "${n}" is used twice`); labels[n] = ops.length; break; }
      case 'choice': add(choice = { op: 'choice', options: [] }); choice = (ops[ops.length - 1] as typeof choice)!; break;
      case 'jump': refs.push({ to: need('a label'), line }); add({ op: 'jump', to: a[0] }); break;
      case 'if': {
        const m = /^(.+?)\s*->\s*(\w+)$/.exec(rest) ?? bad(line, 'write "if condition -> label"');
        refs.push({ to: m[2], line }); add({ op: 'jump', to: m[2], when: check(m[1], line) }); break;
      }
      case 'set': {
        const m = /^(\w+)\s*(=|\+=|-=)\s*(.+)$/.exec(rest) ?? bad(line, 'write "set name = value"');
        add({ op: 'set', name: m[1], how: m[2] as '=', value: check(m[3], line) }); break;
      }
      case 'show': add({ op: 'show', who: need('a character'), mood: a.find((x) => !POSITIONS.includes(x) && x !== a[0] && x !== 'at'), at: a.slice(1).find((x) => POSITIONS.includes(x)) }); break;
      case 'hide': add({ op: 'hide', who: need('a character') }); break;
      case 'bg': case 'music': case 'weather': case 'sfx': add({ op: cmd, name: need('a name') }); break;
      case 'wait': add({ op: 'wait', seconds: Number(need('seconds')) || bad(line, `"${a[0]}" is not a number of seconds`) }); break;
      case 'event': add({ op: 'event', name: need('a name'), args: a.slice(1) }); break;
      case 'end': add({ op: 'end' }); break;
      default: bad(line, `unknown command "${cmd}". Speech looks like "name: words" and narration like "> words"`);
    }
  });
  if (choice && !(choice as Extract<Op, { op: 'choice' }>).options.length) bad(lines.length, 'the last choice has no options');
  for (const r of refs) if (!(r.to in labels)) bad(r.line, `there is no label "${r.to}"`);
  ops.push({ op: 'end', line: lines.length });
  return { ops, labels };
}
export const POSITIONS = ['farleft', 'left', 'center', 'right', 'farright'];

/** Small safe expression reader: numbers, "text", variables, + - * /, comparisons, and / or / not. */
export function evaluate(src: string, vars: Vars): Value {
  const tok = src.match(/"[^"]*"|\d+(?:\.\d+)?|\w+|[<>=!]=|[-+*/()<>]|\S/g) ?? [];
  let i = 0;
  const take = (...t: string[]) => (t.includes(tok[i]) ? tok[i++] : null);
  const atom = (): Value => {
    const t = tok[i++];
    if (t === undefined) throw new Error(`"${src}" is incomplete`);
    if (t === '(') { const v = or(); if (!take(')')) throw new Error(`"${src}" is missing a )`); return v; }
    if (t === '-') return -Number(atom());
    if (t[0] === '"') return t.slice(1, -1);
    if (/^\d/.test(t)) return Number(t);
    if (t === 'true' || t === 'false') return t === 'true';
    if (/^\w+$/.test(t)) return Object.hasOwn(vars, t) ? vars[t] : 0; // unset variables count as 0
    throw new Error(`"${t}" is not understood in "${src}"`);
  };
  const mul = (): Value => { let v = atom(), o; while ((o = take('*', '/'))) v = o === '*' ? Number(v) * Number(atom()) : Number(v) / Number(atom()); return v; };
  const sum = (): Value => { let v = mul(), o; while ((o = take('+', '-'))) { const r = mul(); v = o === '-' ? Number(v) - Number(r) : typeof v === 'string' || typeof r === 'string' ? `${v}${r}` : Number(v) + Number(r); } return v; };
  const cmp = (): Value => {
    const v = sum(), o = take('==', '!=', '>=', '<=', '>', '<');
    if (!o) return v;
    const r = sum();
    return o === '==' ? v === r : o === '!=' ? v !== r : o === '>=' ? v >= r : o === '<=' ? v <= r : o === '>' ? v > r : v < r;
  };
  const not = (): Value => (take('not') ? !not() : cmp());
  const and = (): Value => { let v = not(); while (take('and')) { const r = not(); v = !!v && !!r; } return v; };
  const or = (): Value => { let v = and(); while (take('or')) { const r = and(); v = !!v || !!r; } return v; };
  const v = or();
  if (i < tok.length) throw new Error(`unexpected "${tok[i]}" in "${src}"`);
  return v;
}

export interface Stage { bg: string; music: string; weather: string; actors: Record<string, { mood: string; at: string }> }
export interface Snapshot { label: string; offset: number; vars: Vars; stage: Stage }
export type Stop =
  | { type: 'say'; who: string | null; text: string }
  | { type: 'choice'; options: { text: string; to: string }[] }
  | { type: 'wait'; seconds: number }
  | { type: 'end' };

/** Runs a script. It has no graphics: a view shows what `next()` returns. */
export class StoryRunner {
  vars: Vars; stage: Stage = { bg: '', music: '', weather: 'none', actors: {} };
  onEffect: (e: { type: 'sfx' | 'event'; name: string; args: string[] }) => void = () => {};
  private pc = 0; private at = 0;
  constructor(readonly script: Script, vars: Vars = {}) { this.vars = { ...vars }; }

  /** Continue to the next thing the player has to see or decide. */
  next(): Stop {
    for (let guard = 0; guard < 10000; guard++) {
      const o = this.script.ops[this.pc] ?? { op: 'end' as const };
      this.at = this.pc++;
      switch (o.op) {
        case 'say':
          if (o.who && o.mood && this.stage.actors[o.who]) this.stage.actors[o.who].mood = o.mood;
          return { type: 'say', who: o.who, text: this.fill(o.text) };
        case 'choice': {
          const options = o.options.filter((c) => !c.when || evaluate(c.when, this.vars)).map((c) => ({ text: this.fill(c.text), to: c.to }));
          if (options.length) return { type: 'choice', options };
          break; // every option was hidden: carry on
        }
        case 'jump': if (!o.when || evaluate(o.when, this.vars)) this.jump(o.to); break;
        case 'set': {
          const v = evaluate(o.value, this.vars), old = this.vars[o.name] ?? 0;
          this.vars[o.name] = o.how === '=' ? v : o.how === '+=' ? (typeof old === 'string' ? old + v : Number(old) + Number(v)) : Number(old) - Number(v);
          break;
        }
        case 'show': { const a = this.stage.actors[o.who]; this.stage.actors[o.who] = { mood: o.mood ?? a?.mood ?? 'neutral', at: o.at ?? a?.at ?? 'center' }; break; }
        case 'hide': if (o.who === 'all') this.stage.actors = {}; else delete this.stage.actors[o.who]; break;
        case 'bg': case 'music': case 'weather': this.stage[o.op] = o.name; break;
        case 'sfx': this.onEffect({ type: 'sfx', name: o.name, args: [] }); break;
        case 'event': this.onEffect({ type: 'event', name: o.name, args: o.args }); break;
        case 'wait': return { type: 'wait', seconds: o.seconds };
        case 'end': this.pc = this.at; return { type: 'end' };
      }
    }
    throw new Error('The story is going round in circles without showing any text.');
  }
  jump(label: string) {
    if (!(label in this.script.labels)) throw new Error(`There is no label "${label}".`);
    this.pc = this.script.labels[label];
  }
  private fill(t: string) { return t.replace(/\{(\w+)\}/g, (_, n: string) => String(this.vars[n] ?? '')); }

  /** Everything needed to return to this moment. Stored relative to a label, so small script edits don't break saves. */
  snapshot(): Snapshot {
    let label = '', base = 0;
    for (const [n, i] of Object.entries(this.script.labels)) if (i <= this.at && i >= base) { label = n; base = i; }
    return structuredClone({ label, offset: this.at - base, vars: this.vars, stage: this.stage });
  }
  /** Go back to a snapshot. Call `next()` afterwards to show it. */
  restore(s: Snapshot) {
    if (s.label && !(s.label in this.script.labels)) throw new Error('This save is from an older version of the story.');
    this.pc = Math.min(this.script.ops.length - 1, (s.label ? this.script.labels[s.label] : 0) + s.offset);
    this.vars = structuredClone(s.vars); this.stage = structuredClone(s.stage);
  }
}
