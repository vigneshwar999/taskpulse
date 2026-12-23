import { CHAINS, MAX_LOG_RANGE, blockTime, events, headBlock, wouldAccept, type ChainKey } from "./chain.ts";
import { MIN_SAMPLE, applyEvents, isSettled, type Task } from "./model.ts";

export type State = "working" | "refusing" | "not-finishing" | "quiet" | "unknown";

export interface Recent {
  since: number;
  /** Tasks that finished or ran past their 15 minutes. */
  sent: number;
  finished: number;
  waiting: number;
  /** Tasks at the newest end with no result among them. */
  missedInARow: number;
}

export interface LiveStatus {
  chain: ChainKey;
  state: State;
  checkedAt: number;
  accepts: boolean | null;
  reason: string;
  recent: Recent | null;
}

export function summarise(tasks: Task[], since: number, now: number): Recent {
  const settled = tasks.filter((t) => isSettled(t, now)).sort((a, b) => b.sent - a.sent);
  const first = settled.findIndex((t) => t.done);
  return {
    since,
    sent: settled.length,
    finished: settled.filter((t) => t.done).length,
    waiting: tasks.length - settled.length,
    missedInARow: first < 0 ? settled.length : first,
  };
}

export function decide(accepts: boolean, r: Recent): State {
  if (!accepts) return "refusing";
  if (r.missedInARow >= MIN_SAMPLE) return "not-finishing";
  return r.finished > 0 ? "working" : "quiet";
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
    // Start small; read further back only when there is too little to judge.
    for (const depth of [10_000, MAX_LOG_RANGE]) {
      const start = head.number - depth + 1;
      applyEvents(tasks, await events(chain, start, from - 1));
      from = start;
      recent = summarise([...tasks.values()], await blockTime(chain, start), head.time);
      if (recent.finished > 0 && recent.sent >= MIN_SAMPLE) break;
    }
    return { ...blank, checkedAt: head.time, state: decide(probe.accepts, recent!), accepts: probe.accepts, reason: probe.reason, recent };
  } catch (e) {
    return { ...blank, reason: e instanceof Error ? e.message : String(e) };
  }
}
