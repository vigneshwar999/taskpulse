/**
 * Reads Primus's task contracts and writes the data files the site uses.
 *   node scripts/collect.ts <folder>
 * Continues from the files already in <folder>. It writes nothing for a chain unless the
 * number of tasks read equals the growth of the contract's own task counter.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { advance, type Records } from "../lib/advance.ts";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import { fromShard, pack, toShards, type Shard, type Summary, type Task } from "../lib/model.ts";

const root = process.argv[2] ?? "public/data";
/** How far back a first run reads. The public servers keep about 13 million blocks. */
const FIRST_RUN_BLOCKS = Number(process.env.FIRST_RUN_BLOCKS ?? 12_000_000);

async function load(dir: string): Promise<Records | null> {
  const tasks = new Map<string, Task>();
  let summary: Summary;
  try {
    summary = JSON.parse(await readFile(join(dir, "summary.json"), "utf8")) as Summary;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
  for (const f of await readdir(join(dir, "wallets"))) {
    for (const t of fromShard(JSON.parse(await readFile(join(dir, "wallets", f), "utf8")) as Shard)) tasks.set(t.id, t);
  }
  return { summary, tasks };
}

async function collect(key: ChainKey): Promise<string> {
  const dir = join(root, key);
  const old = await load(dir);
  const next = await advance(key, old, FIRST_RUN_BLOCKS);
  if (!next) return `${key}: nothing new`;
  const { summary } = next;
  const all = [...next.tasks.values()];
  await mkdir(join(dir, "wallets"), { recursive: true });
  const shards = toShards(all);
  // Every group gets a file, so "no such wallet" and "file missing" are never confused.
  for (let i = 0; i < 256; i++) {
    const k = i.toString(16).padStart(2, "0");
    await writeFile(join(dir, "wallets", `${k}.json`), JSON.stringify(shards.get(k) ?? { types: [], wallets: {} }));
  }
  await writeFile(join(dir, "summary.json"), JSON.stringify(summary));
  // Everything in one file, so the site can continue from here by itself. Too big to ship with the site, so git ignores it under public/
  await writeFile(join(dir, "all.json"), JSON.stringify({ summary, tasks: pack(all) }));
  return `${key}: ${all.length} tasks, counter agrees (${summary.counter.start} to ${summary.counter.end}), up to block ${summary.coverage.toBlock}`;
}

const results = await Promise.allSettled(CHAIN_KEYS.map(collect));
for (const r of results) console.log(r.status === "fulfilled" ? r.value : `FAILED ${r.reason instanceof Error ? r.reason.message : r.reason}`);
if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
