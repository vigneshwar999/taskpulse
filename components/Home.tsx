"use client";
import { useEffect, useState } from "react";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import { loadSummary } from "../lib/data.ts";
import type { Summary } from "../lib/model.ts";
import { useLive } from "../lib/useLive.ts";
import { duration } from "../lib/words.ts";
import { Board } from "./Board.tsx";
import { History } from "./History.tsx";
import { Signal } from "./Signal.tsx";
import { WalletForm } from "./WalletForm.tsx";

export function Home() {
  const live = useLive();
  const [data, setData] = useState<Partial<Record<ChainKey, Summary | null>>>({});
  useEffect(() => {
    const load = () => { for (const k of CHAIN_KEYS) void loadSummary(k).then((r) => setData((p) => ({ ...p, [k]: r?.summary ?? null }))); };
    load();
    const id = setInterval(load, 10 * 60_000);
    return () => clearInterval(id);
  }, []);
  const all = CHAIN_KEYS.map((k) => data[k]).filter((s): s is Summary => !!s);
  const age = data.base ? Date.now() / 1000 - data.base.coverage.to : 0;

  return (
    <>
      <Signal summaries={data} live={live} />
      <section className="ask">
        <div className="wrap">
          <h2>What happened to your tasks?</h2>
          <WalletForm />
        </div>
      </section>
      {data.base && <Board summary={data.base} />}
      {data.base === undefined && <section className="wrap block"><p role="status">Loading task figures…</p></section>}
      {data.base === null && <section className="wrap block"><p role="alert">The task figures did not load. Refresh the page to try again.</p></section>}
      {all.length === CHAIN_KEYS.length && <History summaries={all} live={live} />}
      {data.base && <p className="wrap note stamp">Task figures were read {duration(age)} ago. The count matches the contract’s own counter: {(data.base.counter.end - data.base.counter.start).toLocaleString("en-GB")} tasks. The status at the top is always live.</p>}
    </>
  );
}
