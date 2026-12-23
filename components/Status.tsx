"use client";
import type { ChainKey } from "../lib/chain.ts";
import type { Summary } from "../lib/model.ts";
import { CHAIN_NAME, STATE_SHORT, brief, duration, moment, num, openStop, percent } from "../lib/words.ts";
import { Board } from "./Board.tsx";
import { Daily } from "./Daily.tsx";
import { Icon, STATE_ICON } from "./Icon.tsx";
import { usePrimus } from "./Primus.tsx";
import { WalletForm } from "./WalletForm.tsx";

function State({ chain, main }: { chain: ChainKey; main?: boolean }) {
  const { live, data } = usePrimus();
  const s = live[chain];
  const stop = s ? openStop(s.state, data[chain] ?? null) : null;
  const Title = main ? "h1" : "h2";
  return (
    <div className={`tile state ${main ? "main" : ""} ${s?.state ?? "checking"}`}>
      <Title><span>{main ? "Primus on Base" : `${CHAIN_NAME[chain]}, test network`}</span> <b><Icon name={s ? STATE_ICON[s.state] : "ask"} />{s ? STATE_SHORT[s.state] : "Checking…"}</b></Title>
      <p>{stop && <>Since {moment(stop.from)}{main && ` (${duration(s!.checkedAt - stop.from)})`}. </>}{s ? brief(s) : "Asking the Primus contract from your browser."}</p>
    </div>
  );
}

/** True when nothing was sent lately, so the last 7 days end at the last task, not today. */
export const isOld = (s: Summary) => s.coverage.to - s.boards["7d"].to > 3 * 3600;

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="tile stat"><span>{label}</span><b>{value}</b></div>;
}

export function Status() {
  const { data } = usePrimus();
  const base = data.base;
  const b = base?.boards["7d"];
  const span = base && isOld(base) ? "last active 7 days" : "last 7 days";
  const age = base ? Date.now() / 1000 - base.coverage.to : 0;
  return (
    <>
      <section className="tiles" aria-label="Primus now" aria-live="polite">
        <State chain="base" main />
        <State chain="base-sepolia" />
        <Stat label={`Finished, ${span}`} value={b ? `${percent(b.finished, b.sent)}%` : "–"} />
        <Stat label={`Wallets, ${span}`} value={b ? num(b.wallets) : "–"} />
      </section>
      <div className="two">
        <Daily />
        <section className="card look">
          <h2>What happened to your tasks?</h2>
          <WalletForm />
          <ul className="gets">{["Which tasks finished", "Fees waiting for you", "Tasks you have left"].map((t) => <li key={t}><Icon name="check" />{t}</li>)}</ul>
        </section>
      </div>
      {base && <Board summary={base} />}
      {base === undefined && <section className="card"><p role="status">Loading task figures…</p></section>}
      {base === null && <section className="card"><p role="alert">The task figures did not load. Refresh the page to try again.</p></section>}
      {base && <p className="note">Task figures were read {duration(age)} ago. The count matches the contract’s own counter: {num(base.counter.end - base.counter.start)} tasks. The status at the top is always live.</p>}
    </>
  );
}
