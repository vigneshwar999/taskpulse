import { CHAINS, MAX_LOG_RANGE, blockTime, events, headBlock, wouldAccept, type ChainEvent, type ChainKey } from "./chain.ts";
import { loadFresh, loadSummary } from "./data.ts";
import { LOW_RATE, MIN_SAMPLE, TASK_TIMEOUT, applyEvents, isSettled, pointsAtNetwork, strugglingFrom, type Summary, type Task } from "./model.ts";

export type State = "working" | "struggling" | "refusing" | "not-finishing" | "quiet" | "unknown";

export interface Recent {
  since: number;
  /** Tasks sent more than 15 minutes ago. Newer ones could only count as successes, which would flatter the rate. */
  sent: number;
  finished: number;
  /** Newer tasks that already finished, and newer tasks still waiting. */
  justFinished: number;
  waiting: number;
  /** Tasks at the newest end with no result among them. */
  missedInARow: number;
  /** Whether those misses are enough to point at the network rather than one sender. */
  stopped: boolean;
  /** Fewer than 6 in 10 finished, and whether that is broad enough to warn about. */
  low: boolean;
  struggling: boolean;
}

export interface LiveStatus {
  chain: ChainKey;
  state: State;
  checkedAt: number;
  accepts: boolean | null;
  reason: string;
  recent: Recent | null;
}

/** With this share finished, a short look back is enough. */
const CLEARLY_FINE = 0.75;

export function summarise(tasks: Task[], since: number, now: number): Recent {
  const settled = tasks.filter((t) => isSettled(t, now)).sort((a, b) => b.sent - a.sent);
  const first = settled.findIndex((t) => t.done);
  const judged = tasks.filter((t) => now - t.sent >= TASK_TIMEOUT);
  const finished = judged.filter((t) => t.done).length;
  const missed = first < 0 ? settled : settled.slice(0, first);
  return {
    since,
    sent: judged.length,
    finished,
    justFinished: settled.filter((t) => t.done).length - finished,
    waiting: tasks.length - settled.length,
    missedInARow: missed.length,
    stopped: pointsAtNetwork(missed),
    low: judged.length >= MIN_SAMPLE && finished < judged.length * LOW_RATE,
    struggling: strugglingFrom(judged),
  };
}

/** Our records can be older than the live check. This many extra log reads cover about a day. */
export const MAX_BRIDGE = 8;

/**
 * A stop in our records stays open until a task finishes, even when only one wallet is still trying.
 * Any block we have not looked at could hold a result, so the time between the records and the live
 * check is read too. If it is too long to read, the answer is no.
 */
export async function stopStillOpen(records: Pick<Summary, "stops" | "coverage"> | null, liveFrom: number, read: (from: number, to: number) => Promise<ChainEvent[]>, clearTo = 0): Promise<boolean> {
  if (!records?.stops.some((s) => s.kind === "no-results" && s.to === null)) return false;
  const from = Math.max(records.coverage.toBlock, clearTo) + 1;
  if (liveFrom - from > MAX_BRIDGE * MAX_LOG_RANGE) return false;
  const reads: Promise<ChainEvent[]>[] = [];
  for (let a = from; a < liveFrom; a += MAX_LOG_RANGE) reads.push(read(a, Math.min(liveFrom - 1, a + MAX_LOG_RANGE - 1)));
  return !(await Promise.all(reads)).flat().some((e) => e.kind === "result");
}

/** The newest block up to which each open stop is known to have no result, so nothing is read twice. */
const clear = new Map<ChainKey, number>();

export function decide(accepts: boolean, r: Recent, stopOpen = false): State {
  if (!accepts) return "refusing";
  if (r.stopped || (stopOpen && r.missedInARow > 0 && r.finished + r.justFinished === 0)) return "not-finishing";
  if (r.finished + r.justFinished === 0) return "quiet";
  if (r.struggling) return "struggling";
  // Low, but from too few tasks, wallets or types to call it. Never green.
  return r.low ? "quiet" : "working";
}

/** Reads the chain now. Sends nothing and needs no wallet. `origin` is needed only on the server. */
export async function liveStatus(key: ChainKey, origin = ""): Promise<LiveStatus> {
  const chain = CHAINS[key];
  const blank: LiveStatus = { chain: key, state: "unknown", checkedAt: Math.floor(Date.now() / 1000), accepts: null, reason: "", recent: null };
  try {
    const [head, probe] = await Promise.all([headBlock(chain), wouldAccept(chain)]);
    const tasks = new Map<string, Task>();
    let from = head.number + 1;
    let recent: Recent | null = null;
    let results = false;
    // Start small; read further back when there is too little to judge, or when results look weak.
    for (const depth of [10_000, MAX_LOG_RANGE]) {
      const start = head.number - depth + 1;
      const found = await events(chain, start, from - 1);
      results ||= found.some((e) => e.kind === "result");
      applyEvents(tasks, found);
      from = start;
      recent = summarise([...tasks.values()], await blockTime(chain, start), head.time);
      if (recent.sent >= MIN_SAMPLE && recent.finished >= recent.sent * CLEARLY_FINE) break;
    }
    let stopOpen = false;
    if (probe.accepts && !results && !recent!.stopped && recent!.missedInARow > 0) {
      let records = (await loadSummary(key, origin))?.summary ?? null;
      if (!records || from - records.coverage.toBlock > MAX_BRIDGE * MAX_LOG_RANGE) records = (await loadFresh(key, origin)) ?? records;
      stopOpen = await stopStillOpen(records, from, (a, b) => events(chain, a, b), clear.get(key));
      if (stopOpen) clear.set(key, head.number);
    }
    return { ...blank, checkedAt: head.time, state: decide(probe.accepts, recent!, stopOpen), accepts: probe.accepts, reason: probe.reason, recent };
  } catch (e) {
    return { ...blank, reason: e instanceof Error ? e.message : String(e) };
  }
}
