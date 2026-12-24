import { CHAINS, MAX_LOG_RANGE, blockAt, blockTime, events, headBlock, taskCount, wouldAccept, type ChainEvent, type ChainKey } from "./chain.ts";
import { DATA_VERSION, applyEvents, board, byHour, findNoResults, trend, type Summary, type Task } from "./model.ts";
import { confirmRefusals } from "./refusals.ts";

const KEEP_DAYS = 90;
const DAY = 86_400;

export interface Records {
  summary: Summary;
  tasks: Map<string, Task>;
}

/**
 * Reads every block since the old records and counts again. Used by the scheduled job and by the site itself.
 * It throws unless the number of tasks equals the growth of the contract's own counter.
 * Returns null when there is no new block. The old records are not changed.
 */
export async function advance(key: ChainKey, previous: Records | null, firstRunBlocks: number): Promise<Records | null> {
  const chain = CHAINS[key];
  const old = previous?.summary ?? null;
  const tasks = new Map<string, Task>();
  for (const t of previous?.tasks.values() ?? []) tasks.set(t.id, { ...t });
  const head = await headBlock(chain);
  const to = head.number - 25; // stay behind the tip so every server has these blocks
  const now = await blockTime(chain, to);
  const fromBlock = old ? old.coverage.toBlock + 1 : to - firstRunBlocks;
  if (fromBlock > to) return null;

  const ranges: [number, number][] = [];
  for (let a = fromBlock; a <= to; a += MAX_LOG_RANGE) ranges.push([a, Math.min(to, a + MAX_LOG_RANGE - 1)]);
  const parts: ChainEvent[][] = new Array(ranges.length);
  let next = 0;
  const worker = async () => {
    while (next < ranges.length) {
      const i = next++;
      parts[i] = await events(chain, ...ranges[i]!);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  applyEvents(tasks, parts.flat());

  let start = old ? old.counter.start : await taskCount(chain, fromBlock - 1);
  const end = await taskCount(chain, to);
  if (end - start !== tasks.size) throw new Error(`${key}: contract counted ${end - start} tasks but we read ${tasks.size}.`);

  let from = old ? old.coverage.from : await blockTime(chain, fromBlock);
  const oldest = now - KEEP_DAYS * DAY;
  if (from < oldest) {
    for (const t of [...tasks.values()]) if (t.sent < oldest) { tasks.delete(t.id); start++; }
    from = oldest;
  }

  const all = [...tasks.values()];
  const firstBlock = old ? old.coverage.fromBlock : fromBlock;
  const refusals = await confirmRefusals(all, from, now, old, {
    accepts: async (block) => (await wouldAccept(chain, block)).accepts,
    blockAt: (time) => blockAt(chain, time, firstBlock, to),
    timeOf: (block) => blockTime(chain, block),
  });
  for (const m of refusals.unchecked) console.warn(`${key}: could not check the silence from ${m}, left out`);
  const summary: Summary = {
    version: DATA_VERSION,
    chain: key,
    generatedAt: Math.floor(Date.now() / 1000),
    coverage: { fromBlock: firstBlock, toBlock: to, from, to: now },
    counter: { start, end, read: tasks.size },
    lastSent: all.reduce((m, t) => Math.max(m, t.sent), 0),
    lastResult: all.reduce((m, t) => Math.max(m, t.done), 0),
    boards: { "24h": board(all, DAY, now), "7d": board(all, 7 * DAY, now) },
    hours: byHour(all, now),
    trend: trend(all, now),
    stops: [...refusals.stops, ...findNoResults(all, now)].sort((a, b) => a.from - b.from),
    quiet: refusals.quiet,
  };
  return { summary, tasks };
}
