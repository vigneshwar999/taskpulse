import { advance, type Records } from "./advance.ts";
import type { ChainKey } from "./chain.ts";
import { DATA_URL } from "./data.ts";
import { DATA_VERSION, fromShard, pack, type Shard, type Summary } from "./model.ts";

/** The site continues from the published records by itself, so visitors never depend on a schedule. */

/** Records this new are given out again without reading the chain. */
const NEW_ENOUGH = 120;
/** How often to look for a newer published file while this copy of the site stays in memory. */
const LOOK_AGAIN = 3600;

interface Held extends Records {
  /** Where the published file ended. Tasks that changed later are sent to the wallet page. */
  from: number;
  /** When we last looked at the published file. */
  looked: number;
}

const memory = new Map<ChainKey, Held>();
const running = new Map<ChainKey, Promise<Held>>();

async function published(key: ChainKey): Promise<Held> {
  const r = await fetch(`${DATA_URL}/${key}/all.json`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`published records: HTTP ${r.status}`);
  const { summary, tasks } = (await r.json()) as { summary: Summary; tasks: Shard };
  if ((summary.version ?? 0) !== DATA_VERSION) throw new Error("published records have another version");
  return { summary, tasks: new Map(fromShard(tasks).map((t) => [t.id, t])), from: summary.coverage.to, looked: Date.now() / 1000 };
}

async function renew(key: ChainKey): Promise<Held> {
  let held = memory.get(key);
  const now = Date.now() / 1000;
  if (!held) held = await published(key);
  else if (now - held.looked > LOOK_AGAIN) {
    const file = await published(key).catch(() => null);
    // Keep what we already worked out unless the file is ahead of it.
    if (file && file.summary.coverage.to > held.summary.coverage.to) held = file;
    else held = { ...held, from: file?.from ?? held.from, looked: now };
  }
  // Keep the published records even if the chain cannot be read, so the next try is cheaper.
  memory.set(key, held);
  if (now - held.summary.coverage.to < NEW_ENOUGH) return held;
  const next = await advance(key, held, 0);
  if (next) memory.set(key, (held = { ...held, ...next }));
  return held;
}

/** The newest records we can make, and whether the chain could be read. Many visitors cause one refresh. */
export async function fresh(key: ChainKey): Promise<{ held: Held; ok: boolean }> {
  let job = running.get(key);
  if (!job) {
    job = renew(key).finally(() => running.delete(key));
    running.set(key, job);
  }
  try {
    return { held: await job, ok: true };
  } catch (e) {
    console.warn(`${key}: ${e instanceof Error ? e.message : e}`);
    const held = memory.get(key);
    if (held) return { held, ok: false };
    throw e;
  }
}

/** Tasks sent, finished or refunded since the published file, for every wallet: nobody has to say who they are. */
export function changes({ summary, tasks, from }: Held): { from: number; summary: Summary; tasks: Shard } {
  return { from, summary, tasks: pack([...tasks.values()].filter((t) => t.sent > from || t.done > from || t.returned > from)) };
}

/** Shared for 10 minutes. After that the old answer is still given at once while a new one is made. */
export const headers = (ok: boolean) => ({ "Cache-Control": ok ? "public, max-age=0, s-maxage=600, stale-while-revalidate=86400" : "public, max-age=0, s-maxage=60", "Access-Control-Allow-Origin": "*" });

export async function answer(key: string, keys: ChainKey[], make: (h: Held) => unknown): Promise<Response> {
  if (!keys.includes(key as ChainKey)) return new Response("Use base or base-sepolia", { status: 404 });
  try {
    const { held, ok } = await fresh(key as ChainKey);
    return Response.json(make(held), { headers: headers(ok) });
  } catch {
    return Response.json({ error: "The records could not be read just now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
