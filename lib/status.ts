import { CHAINS, MAX_LOG_RANGE, blockTime, events, headBlock, wouldAccept, type ChainKey } from "./chain.ts";
import { LOW_RATE, MIN_SAMPLE, TASK_TIMEOUT, applyEvents, isSettled, pointsAtNetwork, strugglingFrom, type Task } from "./model.ts";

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

export function decide(accepts: boolean, r: Recent): State {
  if (!accepts) return "refusing";
  if (r.stopped) return "not-finishing";
  if (r.finished + r.justFinished === 0) return "quiet";
  if (r.struggling) return "struggling";
  // Low, but from too few tasks, wallets or types to call it. Never green.
  return r.low ? "quiet" : "working";
}

/** Reads the chain now. Sends nothing and needs no wallet. */
export async function liveStatus(key: ChainKey): Promise<LiveStatus> {
  const chain = CHAINS[key];
  const blank: LiveStatus = { chain: key, state: "unknown", checkedAt: Math.floor(Date.now() / 1000), accepts: null, reason: "", recent: null };
  try {
    const [head, probe] = await Promise.all([headBlock(chain), wouldAccept(chain)]);
    const tasks = new Map<string, Task>();
    let from = head.number + 1;
    let recent: Recent | null = null;
    // Start small; read further back when there is too little to judge, or when results look weak.
    for (const depth of [10_000, MAX_LOG_RANGE]) {
      const start = head.number - depth + 1;
      applyEvents(tasks, await events(chain, start, from - 1));
      from = start;
      recent = summarise([...tasks.values()], await blockTime(chain, start), head.time);
      if (recent.sent >= MIN_SAMPLE && recent.finished >= recent.sent * CLEARLY_FINE) break;
    }
    return { ...blank, checkedAt: head.time, state: decide(probe.accepts, recent!), accepts: probe.accepts, reason: probe.reason, recent };
  } catch (e) {
    return { ...blank, reason: e instanceof Error ? e.message : String(e) };
  }
}
