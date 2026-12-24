"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import { loadFresh, loadSummary, newest } from "../lib/data.ts";
import type { Summary } from "../lib/model.ts";
import { useLive, type Live } from "../lib/useLive.ts";

/** undefined while loading, null when the figures did not load. */
export type Summaries = Partial<Record<ChainKey, Summary | null>>;

const Context = createContext<{ live: Live; data: Summaries }>({ live: {}, data: {} });

/** One live check and one copy of the figures, shared by every page. */
export function PrimusProvider({ children }: { children: ReactNode }) {
  const live = useLive();
  const [data, setData] = useState<Summaries>({});
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let on = true;
    const later = (k: ChainKey, ms: number, tries: number) => {
      const t = setTimeout(() => { timers.delete(t); void load(k, tries); }, ms);
      timers.add(t);
    };
    // Show the published files at once, then the figures the site has just brought up to date.
    const load = async (k: ChainKey, tries: number) => {
      const quick = (await loadSummary(k))?.summary ?? null;
      if (!on) return;
      if (quick) setData((p) => ({ ...p, [k]: newest(p[k], quick) }));
      const fresh = await loadFresh(k);
      if (!on) return;
      setData((p) => ({ ...p, [k]: newest(newest(p[k], quick), fresh) }));
      const got = newest(quick, fresh);
      // An old answer means a new one is being made right now: ask again shortly, but not forever.
      const old = !got || Date.now() / 1000 - got.coverage.to > 15 * 60;
      if (old && tries > 0) later(k, 10_000, tries - 1);
      else later(k, 10 * 60_000, 6);
    };
    for (const k of CHAIN_KEYS) void load(k, 6);
    return () => {
      on = false;
      for (const t of timers) clearTimeout(t);
    };
  }, []);
  const value = useMemo(() => ({ live, data }), [live, data]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const usePrimus = () => useContext(Context);
