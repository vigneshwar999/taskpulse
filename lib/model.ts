import type { ChainEvent, ChainKey } from "./chain.ts";

/** Primus's contract gives a task 15 minutes. Before that it is still waiting, not unfinished. */
export const TASK_TIMEOUT = 900;
/** Below this many tasks we show the count but no percentage. */
export const MIN_SAMPLE = 20;
/** One wallet missing again and again is usually its own fault, so a stop needs at least two. */
export const MIN_WALLETS = 2;
/** A burst from one script can use many wallets, so the misses must also be spread over half an hour. */
export const MIN_SPREAD = 1800;

const HOUR = 3600;
const DAY = 86_400;

/** Times are unix seconds. 0 means it has not happened. */
export interface Task {
  id: string;
  who: string;
  type: string;
  sent: number;
  done: number;
  returned: number;
}

export type Outcome = "finished" | "waiting" | "unfinished" | "fee-returned";

export function outcome(t: Task, now: number): Outcome {
  if (t.done) return "finished";
  if (t.returned) return "fee-returned";
  return now - t.sent < TASK_TIMEOUT ? "waiting" : "unfinished";
}

export const isSettled = (t: Task, now: number) => outcome(t, now) !== "waiting";

/** Adds events to a task map. Results for tasks sent before our records are ignored. */
export function applyEvents(tasks: Map<string, Task>, evs: ChainEvent[]): void {
  for (const e of evs) if (e.kind === "sent" && !tasks.has(e.id)) tasks.set(e.id, { id: e.id, who: e.who, type: e.type, sent: e.at, done: 0, returned: 0 });
  for (const e of evs) {
    if (e.kind === "result") {
      const t = tasks.get(e.id);
      if (t && (!t.done || e.at < t.done)) t.done = e.at;
    } else if (e.kind === "returned") {
      for (const id of e.ids) {
        const t = tasks.get(id);
        if (t && !t.returned) t.returned = e.at;
      }
    }
  }
}

export interface TypeStat {
  type: string;
  sent: number;
  finished: number;
  /** Median seconds from sending to result, finished tasks only. */
  seconds: number | null;
  wallets: number;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function byType(tasks: Task[], from: number, to: number, now: number): TypeStat[] {
  const m = new Map<string, { sent: number; finished: number; secs: number[]; who: Set<string> }>();
  for (const t of tasks) {
    if (t.sent < from || t.sent > to || !isSettled(t, now)) continue;
    let s = m.get(t.type);
    if (!s) m.set(t.type, (s = { sent: 0, finished: 0, secs: [], who: new Set() }));
    s.sent++;
    s.who.add(t.who);
    if (t.done) {
      s.finished++;
      s.secs.push(Math.max(0, t.done - t.sent));
    }
  }
  return [...m].map(([type, s]) => ({ type, sent: s.sent, finished: s.finished, seconds: median(s.secs), wallets: s.who.size })).sort((a, b) => b.sent - a.sent || (a.type < b.type ? -1 : 1));
}

/** One row per hour with activity: [hour start, sent, finished]. Waiting tasks are left out. */
export function byHour(tasks: Task[], now: number): [number, number, number][] {
  const m = new Map<number, [number, number, number]>();
  for (const t of tasks) {
    if (!isSettled(t, now)) continue;
    const h = t.sent - (t.sent % HOUR);
    let r = m.get(h);
    if (!r) m.set(h, (r = [h, 0, 0]));
    r[1]++;
    if (t.done) r[2]++;
  }
  return [...m.values()].sort((a, b) => a[0] - b[0]);
}

/** How many days the small bars in the task table cover. */
export const TREND_DAYS = 10;

export interface Trend {
  /** Start of the first day, UTC. */
  from: number;
  /** For each task type, one [sent, finished] pair a day, oldest first. */
  types: Record<string, [number, number][]>;
}

/** Each task type on each of the last days, today included. Waiting tasks are left out. */
export function trend(tasks: Task[], now: number): Trend {
  const from = now - (now % DAY) - (TREND_DAYS - 1) * DAY;
  const types: Trend["types"] = {};
  for (const t of tasks) {
    if (t.sent < from || !isSettled(t, now)) continue;
    const day = (types[t.type] ??= Array.from({ length: TREND_DAYS }, () => [0, 0]))[Math.floor((t.sent - from) / DAY)];
    if (!day) continue;
    day[0]++;
    if (t.done) day[1]++;
  }
  return { from, types };
}

export interface Stop {
  /** refusing: the contract turned new tasks away. no-results: it took them and none finished. */
  kind: "refusing" | "no-results";
  from: number;
  /** null while it is still going on. */
  to: number | null;
  /** no-results only: tasks sent in that time, none finished, and how many wallets sent them. */
  tasks: number;
  wallets: number;
}

/** A long silence. On its own it proves nothing: the contract must be asked whether it was refusing. */
export interface Gap {
  from: number;
  to: number | null;
}

/** Index of the first item greater than x in a sorted list. */
function upper(xs: number[], x: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (xs[m]! <= x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** At least an hour with no new task, when the recent pace would have brought 20 or more. */
export function findGaps(tasks: Task[], start: number, now: number): Gap[] {
  const out: Gap[] = [];
  const sent = tasks.map((t) => t.sent).sort((a, b) => a - b);
  for (let i = 0; i < sent.length; i++) {
    const a = sent[i]!;
    const next = sent[i + 1];
    const gap = (next ?? now) - a;
    if (gap < HOUR || a - start < DAY) continue;
    const count = (span: number) => i + 1 - upper(sent, a - span);
    const perSecond = Math.min(count(6 * HOUR) / (6 * HOUR), count(DAY) / DAY);
    if (perSecond * gap >= MIN_SAMPLE) out.push({ from: a, to: next ?? null });
  }
  return out;
}

/** True when a run of tasks without a result is long, varied and spread out enough to point at the network. */
export function pointsAtNetwork(missed: Task[]): boolean {
  if (missed.length < MIN_SAMPLE) return false;
  const at = missed.map((t) => t.sent);
  return new Set(missed.map((t) => t.who)).size >= MIN_WALLETS && Math.max(...at) - Math.min(...at) >= MIN_SPREAD;
}

/** Fewer than 6 in 10 is low. On Base about 8 in 10 finish in a normal month. */
export const LOW_RATE = 0.6;
export const ENOUGH_TO_WARN = 50;
const WARN_WALLETS = 5;

/** True when low results are broad enough to warn about: not one wallet, one task type or one short burst. */
export function strugglingFrom(judged: Task[]): boolean {
  const missed = judged.filter((t) => !t.done);
  if (judged.length < ENOUGH_TO_WARN || judged.length - missed.length >= judged.length * LOW_RATE) return false;
  const biggest = (key: (t: Task) => string) => {
    const count = new Map<string, number>();
    for (const t of missed) count.set(key(t), (count.get(key(t)) ?? 0) + 1);
    return { groups: count.size, most: Math.max(...count.values()) };
  };
  const wallets = biggest((t) => t.who);
  const at = missed.map((t) => t.sent);
  return wallets.groups >= WARN_WALLETS && wallets.most <= missed.length / 2 && biggest((t) => t.type).most <= missed.length / 2 && Math.max(...at) - Math.min(...at) >= MIN_SPREAD;
}

/** Runs of tasks past their 15 minutes with no result at all, between one result and the next. */
export function findNoResults(tasks: Task[], now: number): Stop[] {
  const out: Stop[] = [];
  const results = tasks.filter((t) => t.done).map((t) => t.done).sort((a, b) => a - b);
  const missed = tasks.filter((t) => !t.done && now - t.sent >= TASK_TIMEOUT).sort((a, b) => a.sent - b.sent);
  const failed = missed.map((t) => t.sent);
  for (let i = 0; i < results.length; i++) {
    const a = results[i]!;
    const next = results[i + 1];
    const lo = upper(failed, a);
    const hi = upper(failed, next === undefined ? now : next - 1);
    const n = hi - lo;
    const run = missed.slice(lo, hi);
    if (pointsAtNetwork(run)) out.push({ kind: "no-results", from: a, to: next ?? null, tasks: n, wallets: new Set(run.map((t) => t.who)).size });
  }
  return out;
}

export interface Board {
  from: number;
  to: number;
  sent: number;
  finished: number;
  wallets: number;
  types: TypeStat[];
}

/** Raise this after any change to how the figures are counted, so old and new figures are never mixed. */
export const DATA_VERSION = 1;

export interface Summary {
  /** Missing in files written before 24 December 2026. */
  version?: number;
  chain: ChainKey;
  generatedAt: number;
  coverage: { fromBlock: number; toBlock: number; from: number; to: number };
  /** The contract's own counter over the same blocks. It must equal the tasks we read. */
  counter: { start: number; end: number; read: number };
  lastSent: number;
  lastResult: number;
  /** Both windows end at the newest task, so a stop does not empty the board. */
  boards: { "24h": Board; "7d": Board };
  hours: [number, number, number][];
  /** Missing in files written before 24 December 2026. */
  trend?: Trend;
  stops: Stop[];
  /** Long silences already checked where the contract was still taking tasks. */
  quiet: number[];
}

export function board(tasks: Task[], span: number, now: number): Board {
  const newest = tasks.reduce((m, t) => (isSettled(t, now) && t.sent > m ? t.sent : m), 0);
  const from = newest - span;
  const inside = tasks.filter((t) => t.sent >= from && t.sent <= newest && isSettled(t, now));
  return {
    from,
    to: newest,
    sent: inside.length,
    finished: inside.filter((t) => t.done).length,
    wallets: new Set(inside.map((t) => t.who)).size,
    types: byType(inside, from, newest, now),
  };
}

/** One file per wallet group: address -> [id, type index, sent, done, returned]. */
export interface Shard {
  types: string[];
  wallets: Record<string, [string, number, number, number, number][]>;
}

export const shardOf = (address: string) => address.toLowerCase().slice(-2);

/** Many tasks in the compact file format, oldest first. */
export function pack(tasks: Iterable<Task>): Shard {
  const s: Shard = { types: [], wallets: {} };
  const index = new Map<string, number>();
  for (const t of [...tasks].sort((a, b) => a.sent - b.sent || (a.id < b.id ? -1 : 1))) {
    let i = index.get(t.type);
    if (i === undefined) index.set(t.type, (i = s.types.push(t.type) - 1));
    (s.wallets[t.who] ??= []).push([t.id, i, t.sent, t.done, t.returned]);
  }
  return s;
}

export function toShards(tasks: Iterable<Task>): Map<string, Shard> {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = shardOf(t.who);
    const g = groups.get(k);
    if (g) g.push(t);
    else groups.set(k, [t]);
  }
  return new Map([...groups].map(([k, g]) => [k, pack(g)]));
}

export function fromShard(s: Shard, only?: string): Task[] {
  const out: Task[] = [];
  const entries = only ? [[only.toLowerCase(), s.wallets[only.toLowerCase()] ?? []] as const] : Object.entries(s.wallets);
  for (const [who, rows] of entries) for (const [id, i, sent, done, returned] of rows) out.push({ id, who, type: s.types[i] ?? "", sent, done, returned });
  return out;
}
