"use client";
import { useMemo, useState } from "react";
import { MIN_SAMPLE, type Summary, type Trend, type TypeStat } from "../lib/model.ts";
import { day, inline, moment, num, percent, seconds, taskName } from "../lib/words.ts";

type Sort = "best" | "worst" | "most";
const SORTS: [Sort, string][] = [["best", "Finish most"], ["worst", "Finish least"], ["most", "Most used"]];
const share = (t: TypeStat) => t.finished / t.sent;
/** What happened, not a promise: these words describe the past days only. */
const past = (p: number): [string, string] => (p >= 80 ? ["Usually finished", "often"] : p >= 50 ? ["Mixed", "mixed"] : ["Rarely finished", "rarely"]);

/** Ten small bars, one a day: the share of that day's tasks that finished. */
function Days({ trend, type }: { trend: Trend; type: string }) {
  const days = trend.types[type] ?? [];
  const text = days.map(([sent, ok], i) => `${day(trend.from + i * 86_400)}: ${sent ? `${ok} of ${sent}` : "none sent"}`);
  return (
    <svg className="days" width="110" height="22" viewBox="0 0 110 22" role="img" aria-label={text.join(", ")}>
      {days.map(([sent, ok], i) => {
        const h = sent ? Math.max(2, (22 * ok) / sent) : 2;
        return <g key={i}><title>{text[i]}</title><rect x={i * 11} y={0} width={11} height={22} fill="transparent" /><rect x={i * 11} y={22 - h} width={7} height={h} rx={1.5} className={sent ? "ok" : "none"} /></g>;
      })}
    </svg>
  );
}

export function Board({ summary }: { summary: Summary }) {
  const [span, setSpan] = useState<"7d" | "24h">("7d");
  const [sort, setSort] = useState<Sort>("best");
  const b = summary.boards[span];
  const untyped = b.types.find((t) => t.type === "");
  const { rows, few } = useMemo(() => {
    const typed = b.types.filter((t) => t.type !== "");
    const enough = typed.filter((t) => t.sent >= MIN_SAMPLE);
    enough.sort((x, y) => (sort === "most" ? y.sent - x.sent : sort === "best" ? share(y) - share(x) : share(x) - share(y)));
    return { rows: enough, few: typed.filter((t) => t.sent < MIN_SAMPLE) };
  }, [b, sort]);
  const old = summary.coverage.to - b.to > 3 * 3600;

  return (
    <section id="tasks" className="card">
      <div className="head">
        <h2>Which tasks finish</h2>
        <div className="tools">
          <div className="pick" role="group" aria-label="Period">
            {(["7d", "24h"] as const).map((k) => <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)}>{k === "7d" ? "7 days" : "24 hours"}</button>)}
          </div>
          <select aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
      </div>
      <p>
          {num(b.finished)} of {num(b.sent)} tasks finished on Base in {old ? "the last active " : "the last "}{span === "7d" ? "7 days" : "24 hours"}, from {num(b.wallets)} wallets.
          {old && ` No task has been sent since ${moment(summary.lastSent)}, so these figures end there.`}
      </p>
      <table className="board">
        <thead><tr><th>Task</th><th>Finished</th>{summary.trend && <th className="wide">Last 10 days</th>}<th className="n wide">Count</th><th className="n wide">Usual time</th><th className="n widest">Wallets</th><th>{span === "7d" ? "In 7 days" : "In 24 hours"}</th></tr></thead>
        <tbody>
          {rows.map((t) => {
            const n = taskName(t.type);
            const p = percent(t.finished, t.sent);
            return (
              <tr key={t.type}>
                <td><b>{n.app}</b> <span>{n.task}</span></td>
                <td><strong>{p}%</strong></td>
                {summary.trend && <td className="wide"><Days trend={summary.trend} type={t.type} /></td>}
                <td className="n wide">{num(t.finished)} of {num(t.sent)}</td>
                <td className="n wide">{seconds(t.seconds)}</td>
                <td className="n widest">{num(t.wallets)}</td>
                <td><span className={`tag ${past(p)[1]}`}>{past(p)[0]}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {few.length > 0 && <p className="note">Not enough data (under {MIN_SAMPLE} tasks): {few.map((t) => `${inline(t.type)} (${t.sent})`).join(", ")}.</p>}
      {untyped && <p className="note">Not listed: {num(untyped.sent)} tasks sent without a task type, by {num(untyped.wallets)} wallet{untyped.wallets === 1 ? "" : "s"}. They count in the total above.</p>}
      <p className="note">A task can end without a result because of the network, or because of the member: a closed tab, or a condition not met. The blockchain does not say which, so a low figure does not mean a task is broken. “Usually finished” means 80% or more in the period shown, and “rarely” means under 50%. “Usual time” is the middle value for tasks that finished.</p>
    </section>
  );
}
