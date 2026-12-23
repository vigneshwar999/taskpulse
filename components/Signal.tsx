"use client";
import { useEffect, useState } from "react";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import type { Summary } from "../lib/model.ts";
import { liveStatus, type LiveStatus } from "../lib/status.ts";
import { CHAIN_NAME, STATE_SHORT, STATE_TITLE, clock, duration, explain, moment, openStop } from "../lib/words.ts";
import { Pulse } from "./Pulse.tsx";

const EVERY = 60_000;

export function Signal({ summaries }: { summaries: Partial<Record<ChainKey, Summary | null>> }) {
  const [chain, setChain] = useState<ChainKey>("base");
  const [live, setLive] = useState<Partial<Record<ChainKey, LiveStatus>>>({});

  useEffect(() => {
    let on = true;
    const check = () => {
      if (document.hidden) return;
      for (const k of CHAIN_KEYS) void liveStatus(k).then((s) => on && setLive((p) => ({ ...p, [k]: s })));
    };
    check();
    const id = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      on = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const s = live[chain];
  const summary = summaries[chain] ?? null;
  const stop = s ? openStop(s.state, summary) : null;

  return (
    <section className={`signal ${s ? s.state : "checking"}`} aria-label="Primus status now">
      <div className="wrap">
        <div className="chains" role="group" aria-label="Network">
          {CHAIN_KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={k === chain} onClick={() => setChain(k)}>
              <b>{CHAIN_NAME[k]}</b>
              <span>{live[k] ? STATE_SHORT[live[k].state] : "Checking…"}</span>
            </button>
          ))}
        </div>
        <div className="say" aria-live="polite">
          <h1>{s ? `${STATE_TITLE[s.state]}${s.state === "unknown" ? "" : ` on ${CHAIN_NAME[chain]}`}` : `Checking Primus on ${CHAIN_NAME[chain]}…`}</h1>
          <p className="since">{stop ? <>Since {moment(stop.from)} <span>({duration(s!.checkedAt - stop.from)})</span></> : "\u00a0"}</p>
          <p className="why">{s ? explain(s) : "Asking the Primus contract from your browser."}</p>
          <p className="when">{s ? `Checked from your browser at ${clock(s.checkedAt)} UTC. Rechecks every minute.` : "\u00a0"}</p>
        </div>
        {summary ? <Pulse summary={summary} state={s?.state} now={s?.checkedAt ?? summary.coverage.to} /> : <div className="pulse-wait" />}
      </div>
    </section>
  );
}
