import { CHAINS, type ChainKey } from "./chain.ts";
import { loadFresh, loadSummary } from "./data.ts";
import { liveStatus } from "./status.ts";
import { STATE_SHORT, openStop } from "./words.ts";

/** Shared for a minute, so many visitors cause one check. */
export const CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=120";

export async function report(key: ChainKey, origin: string) {
  const [live, data] = await Promise.all([liveStatus(key, origin), loadSummary(key, origin)]);
  let stop = openStop(live.state, data?.summary ?? null);
  // A stop newer than the published files is only in the fresh ones.
  if (!stop && (live.state === "refusing" || live.state === "not-finishing")) stop = openStop(live.state, await loadFresh(key, origin));
  const iso = (t: number) => new Date(t * 1000).toISOString();
  return {
    network: CHAINS[key].name,
    contract: CHAINS[key].tasks,
    state: live.state,
    label: STATE_SHORT[live.state],
    since: stop ? iso(stop.from) : null,
    checkedAt: iso(live.checkedAt),
    acceptsTasks: live.accepts,
    reason: live.reason || null,
    recent: live.recent && { since: iso(live.recent.since), sent: live.recent.sent, finished: live.recent.finished, waiting: live.recent.waiting },
  };
}
