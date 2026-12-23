import type { ChainKey } from "../lib/chain.ts";
import type { Summary } from "../lib/model.ts";
import { CHAIN_NAME, day, duration, moment, num } from "../lib/words.ts";

export function History({ summaries }: { summaries: Summary[] }) {
  const rows = summaries.flatMap((s) => s.stops.map((x) => ({ ...x, chain: s.chain as ChainKey, end: x.to ?? s.coverage.to }))).sort((a, b) => b.from - a.from);
  const from = Math.max(...summaries.map((s) => s.coverage.from));
  return (
    <section id="history" className="wrap block">
      <div className="head">
        <h2>Status history</h2>
        <p>Every stop we found since {day(from)}, when our records begin.</p>
      </div>
      {rows.length === 0 ? <p>No stops found.</p> : (
        <ol className="stops">
          {rows.map((r) => (
            <li key={`${r.chain}${r.kind}${r.from}`}>
              <b>{r.kind === "refusing" ? "Not taking tasks" : "Taking tasks, none finishing"}</b>
              <span>{CHAIN_NAME[r.chain]}{r.kind === "no-results" && `, ${num(r.tasks)} tasks without a result`}</span>
              <span>{moment(r.from)} {r.to ? `to ${moment(r.to)}` : "until now"}</span>
              <strong>{r.to ? duration(r.to - r.from) : `${duration(r.end - r.from)}, still going`}</strong>
            </li>
          ))}
        </ol>
      )}
      <p className="note">“Not taking tasks” is listed only when the contract itself refused a test task at that time. Quiet hours do not count. “None finishing” needs 20 or more tasks in a row, from at least two wallets and over at least half an hour, with no result. We do not know the reasons for a stop: ask Primus.</p>
    </section>
  );
}
