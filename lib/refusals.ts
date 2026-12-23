import { findGaps, type Stop, type Summary, type Task } from "./model.ts";

/** What we need from the chain. Passed in, so the rules can be tested without it. */
export interface Ask {
  accepts(block: number): Promise<boolean>;
  blockAt(time: number): Promise<number>;
  timeOf(block: number): Promise<number>;
}

/** The moment the answer changed between two blocks, by halving. */
async function flip(ask: Ask, lo: number, hi: number, acceptsAtLo: boolean): Promise<number> {
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if ((await ask.accepts(m)) === acceptsAtLo) lo = m;
    else hi = m;
  }
  return ask.timeOf(hi);
}

/** Keeps a silence only if the contract really was refusing tasks in the middle of it. */
export async function confirmRefusals(tasks: Task[], from: number, now: number, old: Pick<Summary, "stops" | "quiet"> | null, ask: Ask) {
  const stops: Stop[] = (old?.stops ?? []).filter((s) => s.kind === "refusing" && s.to !== null);
  const quiet = new Set(old?.quiet ?? []);
  const unchecked: number[] = [];
  for (const g of findGaps(tasks, from, now)) {
    if (quiet.has(g.from) || stops.some((s) => s.from >= g.from && (g.to === null || s.from < g.to))) continue;
    const end = g.to ?? now;
    const known = old?.stops.find((s) => s.kind === "refusing" && s.from >= g.from && s.from <= end);
    try {
      const a = await ask.blockAt(g.from);
      const z = await ask.blockAt(end);
      // A stop we already know is refusing at its start; otherwise look in the middle.
      const m = known ? await ask.blockAt(known.from + 5) : await ask.blockAt(Math.floor((g.from + end) / 2));
      if (!known && (await ask.accepts(m))) {
        if (g.to !== null) quiet.add(g.from);
        continue;
      }
      const start = known ? known.from : await flip(ask, a, m, true);
      const still = !(await ask.accepts(z));
      stops.push({ kind: "refusing", from: start, to: still ? g.to : await flip(ask, m, z, false), tasks: 0, wallets: 0 });
    } catch {
      if (known) stops.push({ ...known, to: g.to });
      else unchecked.push(g.from);
    }
  }
  return { stops, quiet: [...quiet].sort((a, b) => a - b), unchecked };
}
