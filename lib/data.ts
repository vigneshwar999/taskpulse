import type { ChainKey } from "./chain.ts";
import { fromShard, shardOf, type Shard, type Summary, type Task } from "./model.ts";

/** Where the scheduled job publishes fresh files. The copy shipped with the site is the fallback. */
export const DATA_URL = process.env.NEXT_PUBLIC_DATA_URL ?? "https://raw.githubusercontent.com/vigneshwar999/taskpulse/data";

export interface Loaded {
  summary: Summary;
  base: string;
}

async function get<T>(url: string, timeout = 10_000): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(timeout) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Takes whichever copy is newer. `origin` is needed only on the server. */
export async function loadSummary(chain: ChainKey, origin = ""): Promise<Loaded | null> {
  const bases = [DATA_URL, `${origin}/data`];
  const found = await Promise.all(bases.map(async (base) => ({ base, summary: await get<Summary>(`${base}/${chain}/summary.json`) })));
  const ok = found.filter((f): f is Loaded => f.summary !== null);
  return ok.sort((a, b) => b.summary.coverage.to - a.summary.coverage.to)[0] ?? null;
}

/** Downloads the group a wallet belongs to, so the file name shows only its last two characters. */
export async function loadWallet(chain: ChainKey, base: string, address: string): Promise<Task[] | null> {
  const s = await get<Shard>(`${base}/${chain}/wallets/${shardOf(address)}.json`);
  return s ? fromShard(s, address) : null;
}

/** The figures the site brings up to date by itself. Slower than loadSummary when nobody has asked for a while. */
export const loadFresh = (chain: ChainKey, origin = "") => get<Summary>(`${origin}/api/fresh/${chain}`, 30_000);

export const newest = (a: Summary | null | undefined, b: Summary | null | undefined): Summary | null => (a && b ? (b.coverage.to > a.coverage.to ? b : a) : (a ?? b ?? null));

export interface Changes {
  from: number;
  summary: Summary;
  tasks: Shard;
}

/** What happened after the published files, for all wallets. The address never leaves the browser. */
export const loadChanges = (chain: ChainKey) => get<Changes>(`/api/fresh/${chain}/tasks`, 8_000);

/** Adds the changes to a wallet's list. If they start after the list ends, something could be missing, so they are left out. */
export function withChanges(list: { summary: Summary; tasks: Task[] }, c: Changes | null, address: string): { summary: Summary; tasks: Task[] } {
  if (!c || c.from > list.summary.coverage.to || c.summary.coverage.to <= list.summary.coverage.to) return list;
  const all = new Map(list.tasks.map((t) => [t.id, t]));
  for (const t of fromShard(c.tasks, address)) all.set(t.id, t);
  return { summary: c.summary, tasks: [...all.values()] };
}
