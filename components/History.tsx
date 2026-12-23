"use client";
import { CHAIN_KEYS } from "../lib/chain.ts";
import type { Summary } from "../lib/model.ts";
import { CHAIN_NAME, STATE_TITLE, day, duration, endedSince, explain, moment, num } from "../lib/words.ts";
import { Icon, STATE_ICON } from "./Icon.tsx";
import { PageHead } from "./PageHead.tsx";
import { usePrimus } from "./Primus.tsx";

export function History() {
  const { live, data } = usePrimus();
  const summaries = CHAIN_KEYS.map((k) => data[k]).filter((s): s is Summary => !!s);
  const loaded = summaries.length === CHAIN_KEYS.length;
  const failed = CHAIN_KEYS.some((k) => data[k] === null);
  const rows = summaries.flatMap((s) => s.stops.map((x) => ({ ...x, chain: s.chain, end: x.to ?? live[s.chain]?.checkedAt ?? s.coverage.to, over: endedSince(x, live[s.chain]) }))).sort((a, b) => b.from - a.from);
  return (
    <PageHead title="Status history" status={false}>
      <section className="card">
        <h2>Right now</h2>
        <ul className="nowlist">
          {CHAIN_KEYS.map((k) => {
            const s = live[k];
            return <li key={k} className={`line ${s?.state ?? "checking"}`}><b><Icon name={s ? STATE_ICON[s.state] : "ask"} /> {s ? `${STATE_TITLE[s.state]}${s.state === "unknown" ? "" : ` on ${CHAIN_NAME[k]}`}` : `Checking ${CHAIN_NAME[k]}…`}</b><p>{s ? explain(s) : ""}</p></li>;
          })}
        </ul>
      </section>
      <section className="card">
        <h2>Every stop we found</h2>
        {loaded && <p>Since {day(Math.max(...summaries.map((s) => s.coverage.from)))}, when our records begin.</p>}
        {!loaded && !failed && <p role="status">Loading…</p>}
        {failed && <p role="alert">The records did not load. Refresh the page to try again.</p>}
        {loaded && rows.length === 0 && <p>No stops found.</p>}
        {loaded && rows.length > 0 && (
          <ol className="stops">
            {rows.map((r) => (
              <li key={`${r.chain}${r.kind}${r.from}`}>
                <b>{r.kind === "refusing" ? "Not taking tasks" : "Taking tasks, none finishing"}</b>
                <span>{CHAIN_NAME[r.chain]}{r.kind === "no-results" && `, ${num(r.tasks)} tasks${r.wallets ? ` from ${num(r.wallets)} wallets` : ""} without a result`}</span>
                <span>{moment(r.from)} {r.to ? `to ${moment(r.to)}` : r.over ? "" : "until now"}</span>
                <strong>{r.to ? duration(r.to - r.from) : r.over ? "Over. End time is being confirmed" : `${duration(r.end - r.from)}, still going`}</strong>
              </li>
            ))}
          </ol>
        )}
        <p className="note">“Not taking tasks” is listed only when the contract itself refused a test task at that time. Quiet hours do not count. “None finishing” needs 20 or more tasks in a row, from at least two wallets and over at least half an hour, with no result. Times when fewer tasks than usual finished are not listed. We do not know the reasons for a stop: ask Primus.</p>
      </section>
    </PageHead>
  );
}
