"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import { loadSummary } from "../lib/data.ts";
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
    // Every 10 minutes, or again after 10 seconds when nothing came back.
    const load = async (k: ChainKey) => {
      const r = await loadSummary(k);
      if (!on) return;
      setData((p) => ({ ...p, [k]: r?.summary ?? p[k] ?? null }));
      const t = setTimeout(() => { timers.delete(t); void load(k); }, r ? 10 * 60_000 : 10_000);
      timers.add(t);
    };
    for (const k of CHAIN_KEYS) void load(k);
    return () => {
      on = false;
      for (const t of timers) clearTimeout(t);
    };
  }, []);
  const value = useMemo(() => ({ live, data }), [live, data]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const usePrimus = () => useContext(Context);
