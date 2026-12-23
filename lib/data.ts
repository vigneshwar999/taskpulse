import type { ChainKey } from "./chain.ts";
import { fromShard, shardOf, type Shard, type Summary, type Task } from "./model.ts";

/** Where the scheduled job publishes fresh files. The copy shipped with the site is the fallback. */
export const DATA_URL = process.env.NEXT_PUBLIC_DATA_URL ?? "https://raw.githubusercontent.com/vigneshwar999/taskpulse/data";

export interface Loaded {
  summary: Summary;
  base: string;
}

async function get<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(10_000) });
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
