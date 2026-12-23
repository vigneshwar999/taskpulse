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
    const load = () => { for (const k of CHAIN_KEYS) void loadSummary(k).then((r) => setData((p) => ({ ...p, [k]: r?.summary ?? p[k] ?? null }))); };
    load();
    const id = setInterval(load, 10 * 60_000);
    return () => clearInterval(id);
  }, []);
  const value = useMemo(() => ({ live, data }), [live, data]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const usePrimus = () => useContext(Context);
