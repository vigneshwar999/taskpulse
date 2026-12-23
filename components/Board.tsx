"use client";
import { useMemo, useState } from "react";
import { MIN_SAMPLE, type Summary, type TypeStat } from "../lib/model.ts";
import { inline, moment, num, percent, seconds, taskName } from "../lib/words.ts";

type Sort = "best" | "worst" | "most";
const SORTS: [Sort, string][] = [["best", "Finish most"], ["worst", "Finish least"], ["most", "Most used"]];
const share = (t: TypeStat) => t.finished / t.sent;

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
    <section id="tasks" className="wrap block">
      <div className="head">
        <h2>Which tasks finish</h2>
        <p>
          {num(b.finished)} of {num(b.sent)} tasks finished on Base in {old ? "the last active " : "the last "}{span === "7d" ? "7 days" : "24 hours"}, from {num(b.wallets)} wallets.
          {old && ` No task has been sent since ${moment(summary.lastSent)}, so these figures end there.`}
        </p>
      </div>
      <div className="tools">
        <div role="group" aria-label="Period">
          {(["7d", "24h"] as const).map((k) => <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)}>{k === "7d" ? "7 days" : "24 hours"}</button>)}
        </div>
        <div role="group" aria-label="Order">
          {SORTS.map(([k, label]) => <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>{label}</button>)}
        </div>
      </div>
      <table className="board">
        <thead><tr><th>Task</th><th>Finished</th><th className="n">Count</th><th className="n">Usual time</th><th className="n wide">Wallets</th></tr></thead>
        <tbody>
          {rows.map((t) => {
            const n = taskName(t.type);
            const p = percent(t.finished, t.sent);
            return (
              <tr key={t.type}>
                <td><b>{n.app}</b><span>{n.task}</span></td>
                <td><div className="share"><strong>{p}%</strong><i aria-hidden="true"><u style={{ width: `${p}%` }} /></i></div></td>
                <td className="n">{num(t.finished)} of {num(t.sent)}</td>
                <td className="n">{seconds(t.seconds)}</td>
                <td className="n wide">{num(t.wallets)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {few.length > 0 && <p className="note">Not enough data (under {MIN_SAMPLE} tasks): {few.map((t) => `${inline(t.type)} (${t.sent})`).join(", ")}.</p>}
      {untyped && <p className="note">Not listed: {num(untyped.sent)} tasks sent without a task type, by {num(untyped.wallets)} wallet{untyped.wallets === 1 ? "" : "s"}. They count in the total above.</p>}
      <p className="note">A task can end without a result because of the network, or because of the member: a closed tab, or a condition not met. The blockchain does not say which, so a low figure does not mean a task is broken. “Usual time” is the middle value for tasks that finished.</p>
    </section>
  );
}
