import type { Summary } from "./model.ts";
import type { State } from "./status.ts";

const DAY = 86_400;

export interface Row {
  from: number;
  sent: number;
  finished: number;
  stopped: boolean;
  /** Our records end before this day does. */
  open: boolean;
}

/**
 * Days in UTC, oldest first, ending today. The records can be older than the live check, so a day they
 * do not fully cover is called stopped only while the live check does not say otherwise.
 */
export function daily(s: Summary, now: number, count: number, live?: State): Row[] {
  const last = now - (now % DAY);
  const rows = Array.from({ length: count }, (_, i) => ({ from: last - (count - 1 - i) * DAY, sent: 0, finished: 0, stopped: false, open: last - (count - 2 - i) * DAY > s.coverage.to }));
  const back = live !== undefined && live !== "refusing" && live !== "unknown";
  for (const [t, sent, finished] of s.hours) {
    const r = rows[Math.floor((t - rows[0]!.from) / DAY)];
    if (r && t >= rows[0]!.from) { r.sent += sent; r.finished += finished; }
  }
  for (const r of rows) r.stopped = r.sent === 0 && !(r.open && back) && s.stops.some((x) => x.kind === "refusing" && x.from < r.from + DAY && (x.to ?? now) > r.from);
  return rows;
}

/** A round step so that three steps cover the largest value. */
export function scaleStep(max: number): number {
  const raw = Math.max(1, max / 3);
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((x) => x * mag >= raw && Number.isInteger(x * mag))! * mag;
}
