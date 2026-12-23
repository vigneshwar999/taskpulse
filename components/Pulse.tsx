"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Summary } from "../lib/model.ts";
import type { State } from "../lib/status.ts";
import { clock, day, num, openStop } from "../lib/words.ts";

const HOUR = 3600;
const DAY = 86_400;
const H = 176;
const TOP = 26;
const BASE = 150;

/** Hour by hour: finished tasks at the bottom, unfinished ones on top. */
export function Pulse({ summary, state, now }: { summary: Summary; state?: State; now: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const end = Math.max(now, summary.coverage.to);
  const last = end - (end % HOUR);
  const days = w && w < 560 ? 4 : 9;
  const count = days * 24;
  const first = last - (count - 1) * HOUR;
  const map = new Map(summary.hours.map((h) => [h[0], h]));
  const rows = Array.from({ length: count }, (_, i) => map.get(first + i * HOUR) ?? ([first + i * HOUR, 0, 0] as [number, number, number]));
  const max = Math.max(10, ...rows.map((r) => r[1]));
  const step = w / count;
  const bar = Math.max(1, step - (step > 4 ? 1.5 : 0.75));
  const y = (v: number) => (v / max) * (BASE - TOP);
  const x = (t: number) => ((t - first) / HOUR) * step;
  const stop = state ? openStop(state, summary) : null;
  const midnights = rows.filter((r) => r[0] % DAY === 0).map((r) => r[0]);
  const hit = at === null ? null : rows[at];

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(count - 1, Math.max(0, Math.floor((e.clientX - r.left) / step))));
  };

  const byDay = new Map<number, [number, number]>();
  for (const [t, a, b] of rows) {
    const d = t - (t % DAY);
    const p = byDay.get(d) ?? [0, 0];
    byDay.set(d, [p[0] + a, p[1] + b]);
  }

  return (
    <figure className="pulse">
      <figcaption>
        <span>Tasks sent each hour, last {days} days</span>
        <span className="key"><i className="k-ok" /> Finished <i className="k-no" /> Not finished</span>
      </figcaption>
      <div ref={box} className="plot">
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`Tasks sent each hour over ${days} days. The table below has the daily numbers.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
            {midnights.map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={TOP} y2={BASE} className="tick" />)}
            {stop && x(stop.from) < w && <rect x={Math.max(0, x(stop.from))} y={TOP} width={w - Math.max(0, x(stop.from))} height={BASE - TOP} className="halt" />}
            {rows.map(([t, sent, ok]) => {
              const a = y(ok);
              const b = y(sent - ok);
              return (
                <g key={t}>
                  {ok > 0 && <rect x={x(t)} y={BASE - a} width={bar} height={a} className="ok" />}
                  {sent > ok && <rect x={x(t)} y={BASE - a - b} width={bar} height={Math.max(1, b - (a > 3 ? 1 : 0))} className="no" />}
                </g>
              );
            })}
            <line x1={0} x2={w} y1={BASE + 0.5} y2={BASE + 0.5} className="axis" />
            {midnights.map((t, i) => (days > 5 && w < 760 && i % 2 ? null : x(t) < w - 44 && <text key={t} x={x(t) + 4} y={H - 8}>{day(t)}</text>))}
            <text x={0} y={16}>{num(max)} an hour</text>
            {at !== null && <rect x={x(rows[at]![0]) - 1} y={TOP} width={bar + 2} height={BASE - TOP} className="hover" />}
          </svg>
        )}
        {hit && (
          <div className="tip" style={{ left: Math.min(w - 170, Math.max(0, x(hit[0]) - 80)) }}>
            <b>{day(hit[0])}, {clock(hit[0])} to {clock(hit[0] + HOUR)}</b>
            {hit[1] ? `${num(hit[2])} of ${num(hit[1])} finished` : hit[0] > summary.coverage.to ? "Not counted yet" : "No tasks sent"}
          </div>
        )}
      </div>
      <details>
        <summary>Numbers by day</summary>
        <table><thead><tr><th>Day (UTC)</th><th>Sent</th><th>Finished</th></tr></thead>
          <tbody>{[...byDay].map(([d, [a, b]]) => <tr key={d}><td>{day(d)}</td><td>{num(a)}</td><td>{num(b)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
