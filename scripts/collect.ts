/**
 * Reads Primus's task contracts and writes the data files the site uses.
 *   node scripts/collect.ts <folder>
 * Continues from the files already in <folder>. It writes nothing for a chain unless the
 * number of tasks read equals the growth of the contract's own task counter.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CHAINS, CHAIN_KEYS, MAX_LOG_RANGE, blockAt, blockTime, events, headBlock, taskCount, wouldAccept, type ChainEvent, type ChainKey } from "../lib/chain.ts";
import { applyEvents, board, byHour, findNoResults, fromShard, toShards, trend, type Shard, type Summary, type Task } from "../lib/model.ts";
import { confirmRefusals } from "../lib/refusals.ts";

const root = process.argv[2] ?? "public/data";
/** How far back a first run reads. The public servers keep about 13 million blocks. */
const FIRST_RUN_BLOCKS = Number(process.env.FIRST_RUN_BLOCKS ?? 12_000_000);
const KEEP_DAYS = 90;
const DAY = 86_400;

async function load(dir: string): Promise<{ summary: Summary | null; tasks: Map<string, Task> }> {
  const tasks = new Map<string, Task>();
  let summary: Summary;
  try {
    summary = JSON.parse(await readFile(join(dir, "summary.json"), "utf8")) as Summary;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { summary: null, tasks };
    throw e;
  }
  for (const f of await readdir(join(dir, "wallets"))) {
    for (const t of fromShard(JSON.parse(await readFile(join(dir, "wallets", f), "utf8")) as Shard)) tasks.set(t.id, t);
  }
  return { summary, tasks };
}

async function collect(key: ChainKey): Promise<string> {
  const chain = CHAINS[key];
  const dir = join(root, key);
  const { summary: old, tasks } = await load(dir);
  const head = await headBlock(chain);
  const to = head.number - 25; // stay behind the tip so every server has these blocks
  const now = await blockTime(chain, to);
  const fromBlock = old ? old.coverage.toBlock + 1 : to - FIRST_RUN_BLOCKS;
  if (fromBlock > to) return `${key}: nothing new`;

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
  if (end - start !== tasks.size) throw new Error(`${key}: contract counted ${end - start} tasks but we read ${tasks.size}. Nothing written.`);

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
  for (const m of refusals.unchecked) console.log(`${key}: could not check the silence from ${m}, left out`);
  const summary: Summary = {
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
  await mkdir(join(dir, "wallets"), { recursive: true });
  const shards = toShards(all);
  // Every group gets a file, so "no such wallet" and "file missing" are never confused.
  for (let i = 0; i < 256; i++) {
    const k = i.toString(16).padStart(2, "0");
    await writeFile(join(dir, "wallets", `${k}.json`), JSON.stringify(shards.get(k) ?? { types: [], wallets: {} }));
  }
  await writeFile(join(dir, "summary.json"), JSON.stringify(summary));
  return `${key}: ${tasks.size} tasks, counter agrees (${start} to ${end}), blocks ${fromBlock} to ${to}`;
}

const results = await Promise.allSettled(CHAIN_KEYS.map(collect));
for (const r of results) console.log(r.status === "fulfilled" ? r.value : `FAILED ${r.reason instanceof Error ? r.reason.message : r.reason}`);
if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
