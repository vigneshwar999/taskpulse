"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CHAIN_KEYS, type ChainKey } from "../lib/chain.ts";
import { daily, scaleStep } from "../lib/daily.ts";
import { CHAIN_NAME, dayOnly, day, num } from "../lib/words.ts";
import { usePrimus } from "./Primus.tsx";

const H = 258;
const LEFT = 36;
const TOP = 34;
const FLOOR = H - 26;

const short = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n));

export function Daily() {
  const { live, data } = usePrimus();
  const [chain, setChain] = useState<ChainKey>("base");
  const [at, setAt] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const s = data[chain];

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = s ? daily(s, Math.max(live[chain]?.checkedAt ?? 0, s.coverage.to), w && w < 480 ? 6 : 10) : [];
  const step = scaleStep(Math.max(1, ...rows.map((r) => Math.max(r.finished, r.sent - r.finished))));
  const y = (v: number) => FLOOR - (v / (step * 3)) * (FLOOR - TOP);
  const col = rows.length ? (w - LEFT) / rows.length : 0;
  const bar = Math.min(12, col / 4);
  const peak = rows.reduce((m, r, i) => (r.finished > (rows[m]?.finished ?? 0) ? i : m), 0);
  const shown = at ?? (rows[peak]?.finished ? peak : null);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / col);
    setAt(i >= 0 && i < rows.length ? i : null);
  };
  const r = shown === null ? null : rows[shown];
  const behind = r && s && r.sent === 0 && r.from > s.coverage.to;
  const label = !r ? "" : at === null ? num(r.finished) : r.stopped ? "Stopped: no tasks" : behind ? "Not counted yet" : r.sent ? `${num(r.finished)} finished, ${num(r.sent - r.finished)} not` : "No tasks";
  const wide = label.length * 7.3 + 22;
  const x = (i: number) => LEFT + col * (i + 0.5);

  return (
    <section className="card">
      <div className="head">
        <h2>Tasks each day</h2>
        <div className="pick" role="group" aria-label="Network">
          {CHAIN_KEYS.map((k) => <button key={k} type="button" aria-pressed={k === chain} onClick={() => { setChain(k); setAt(null); }}>{CHAIN_NAME[k]}</button>)}
        </div>
      </div>
      <p className="key"><span><i className="k-ok" />Finished</span><span><i className="k-no" />Not finished</span>{rows.some((q) => q.stopped) && <span><i className="k-stop" />Stopped</span>}</p>
      <div ref={box} className="plot">
        {w > 0 && s && (
          <svg width={w} height={H} role="img" aria-label={`Tasks each day on ${CHAIN_NAME[chain]}, last ${rows.length} days. The numbers are in the table below.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
            <defs><pattern id="stopped" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#fdeee6" /><rect width="1.7" height="7" fill="#f25c1f" /></pattern></defs>
            {[0, 1, 2, 3].map((i) => <g key={i}><line x1={LEFT} x2={w} y1={y(i * step)} y2={y(i * step)} className={i ? "grid" : "axis"} /><text x={0} y={y(i * step) + 4}>{short(i * step)}</text></g>)}
            {rows.map((q, i) => (
              <g key={q.from}>
                {q.stopped && <rect x={x(i) - Math.min(17, col * 0.4)} y={TOP} width={Math.min(34, col * 0.8)} height={FLOOR - TOP} rx={6} fill="url(#stopped)" />}
                {q.finished > 0 && <rect x={x(i) - bar - 1} y={y(q.finished)} width={bar} height={FLOOR - y(q.finished)} rx={3} className="ok" />}
                {q.sent > q.finished && <rect x={x(i) + 1} y={y(q.sent - q.finished)} width={bar} height={FLOOR - y(q.sent - q.finished)} rx={3} className="no" />}
                <text x={x(i)} y={H - 6} textAnchor="middle" className={i === at ? "now" : ""}>{i === 0 || new Date(q.from * 1000).getUTCDate() === 1 ? day(q.from) : dayOnly(q.from)}</text>
              </g>
            ))}
            {r && shown !== null && (
              <g transform={`translate(${Math.min(w - wide / 2, Math.max(wide / 2, x(shown)))},${Math.max(0, y(Math.max(r.finished, r.sent - r.finished)) - 32)})`}>
                <rect x={-wide / 2} width={wide} height={25} rx={6} className="tip" /><text y={17.5} textAnchor="middle" className="tiptext">{label}</text>
              </g>
            )}
          </svg>
        )}
        {s === undefined && <p role="status">Loading…</p>}
        {s === null && <p role="alert">These figures did not load. Refresh the page to try again.</p>}
      </div>
      {s && (
        <details>
          <summary>Numbers by day</summary>
          <table className="plain-table"><thead><tr><th>Day (UTC)</th><th className="n">Finished</th><th className="n">Not finished</th></tr></thead>
            <tbody>{rows.map((q) => <tr key={q.from}><td>{day(q.from)}</td><td className="n">{num(q.finished)}</td><td className="n">{q.stopped ? "Stopped" : num(q.sent - q.finished)}</td></tr>)}</tbody></table>
        </details>
      )}
    </section>
  );
}
