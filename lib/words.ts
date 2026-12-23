import names from "./task-names.json" with { type: "json" };
import type { ChainKey } from "./chain.ts";
import type { LiveStatus, State } from "./status.ts";
import { MIN_SAMPLE, type Stop, type Summary } from "./model.ts";

const NAMES = names.tasks as Record<string, { app: string; task: string }>;

export const NAMED_TYPES = Object.keys(NAMES);
export const NAMES_READ_ON = names.readOn;

export function taskName(type: string): { app: string; task: string } {
  if (NAMES[type]) return NAMES[type];
  if (type === "") return { app: "No task name", task: "Sent without a type, so not from a named points task" };
  return { app: "Unnamed task", task: type.slice(0, 8) };
}

/** "CapCut video creation count", keeping words such as KYC and PnL as they are. */
export function inline(type: string): string {
  const { app, task } = taskName(type);
  return `${app} ${/^[A-Z][a-z]/.test(task) ? task[0]!.toLowerCase() + task.slice(1) : task}`;
}

export const CHAIN_NAME: Record<ChainKey, string> = { base: "Base", "base-sepolia": "Base Sepolia" };

export const STATE_TITLE: Record<State, string> = {
  working: "Primus is working",
  struggling: "Fewer Primus tasks are finishing",
  refusing: "Primus is not taking tasks",
  "not-finishing": "Primus takes tasks but none are finishing",
  quiet: "Primus is taking tasks",
  unknown: "Can’t tell right now",
};

export const STATE_SHORT: Record<State, string> = {
  working: "Working",
  struggling: "Struggling",
  refusing: "Not taking tasks",
  "not-finishing": "Not finishing tasks",
  quiet: "Taking tasks",
  unknown: "Can’t tell",
};

/** Share that finished from 25 Nov 2026 until the trouble of 21 and 22 Dec: 83% on Base, 91% on Base Sepolia. */
const USUAL: Record<ChainKey, string> = { base: "8 in 10", "base-sepolia": "9 in 10" };

export function openStop(state: State, s: Summary | null): Stop | null {
  const kind = state === "refusing" ? "refusing" : state === "not-finishing" ? "no-results" : null;
  return (kind && s?.stops.find((x) => x.kind === kind && x.to === null)) || null;
}

/** The records can be half an hour behind the live check. When they disagree, the live check wins. */
export function endedSince(stop: Stop, live: LiveStatus | undefined): boolean {
  if (stop.to !== null || !live || live.state === "unknown") return false;
  return stop.kind === "refusing" ? live.accepts === true : !!live.recent && live.recent.finished + live.recent.justFinished > 0 && live.recent.missedInARow < MIN_SAMPLE;
}

export function explain(s: LiveStatus): string {
  const r = s.recent;
  const span = r ? duration(s.checkedAt - r.since) : "";
  switch (s.state) {
    case "refusing":
      return `We asked the Primus contract if it would accept a new task. It answered “${s.reason}”. A task sent now would fail.`;
    case "not-finishing":
      return `The contract still accepts tasks and their fees, but ${r!.missedInARow === 1 ? "the last task" : `the last ${r!.missedInARow} tasks`} got no result.`;
    case "working":
      return r!.sent === 0 ? `${r!.justFinished} task${r!.justFinished === 1 ? "" : "s"} finished in the last 15 minutes.` : `${r!.finished} of ${r!.sent} tasks finished in the last ${span}.`;
    case "struggling":
      return `Only ${r!.finished} of ${r!.sent} tasks finished in the last ${span}. Usually about ${USUAL[s.chain]} finish. Many wallets and task types are affected. If a task fails, you have to claim its fee back.`;
    case "quiet":
      if (r!.low && r!.finished > 0) return `Only ${r!.finished} of ${r!.sent} tasks finished in the last ${span}. That is low, but it comes from too few tasks, wallets or task types to say whether Primus is at fault.`;
      if (r!.sent >= 20 && r!.finished === 0 && r!.justFinished > 0) return `${r!.justFinished} task${r!.justFinished === 1 ? "" : "s"} finished in the last 15 minutes, but none of the ${r!.sent} before that did. It is too early to say Primus is back.`;
      if (r!.sent >= 20 && r!.finished === 0) return `The last ${r!.sent} tasks got no result, but they came from one wallet or one short burst, so we can’t say whether Primus is at fault.`;
      return r!.sent === 0 ? `No tasks were sent in the last ${span}, so we can’t say whether they finish.` : `Only ${r!.sent} tasks in the last ${span}, too few to say whether they finish.`;
    default:
      return "The public blockchain servers did not answer. This says nothing about Primus itself.";
  }
}

/** One short sentence for the status boxes. The longer reasons are on the history page. */
export function brief(s: LiveStatus): string {
  const r = s.recent;
  switch (s.state) {
    case "refusing":
      return `A task sent now would fail${s.reason ? `: the contract answers “${s.reason}”` : ""}.`;
    case "not-finishing":
      return `${r!.missedInARow === 1 ? "The last task" : `The last ${num(r!.missedInARow)} tasks`} got no result. Fees are still taken.`;
    case "struggling":
      return `Only ${num(r!.finished)} of ${num(r!.sent)} recent tasks finished. Usually about ${USUAL[s.chain]} do.`;
    default:
      return explain(s);
  }
}

const UTC = { timeZone: "UTC" } as const;
const DAY_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...UTC });
const TIME_FMT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...UTC });
export const day = (t: number) => DAY_FMT.format(t * 1000);
export const dayOnly = (t: number) => String(new Date(t * 1000).getUTCDate());
export const clock = (t: number) => TIME_FMT.format(t * 1000);
export const moment = (t: number) => `${day(t)}, ${clock(t)} UTC`;

export function duration(sec: number): string {
  const m = Math.max(0, Math.round(sec / 60));
  if (m < 1) return "less than a minute";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 && h < 6 ? `${h} h ${m % 60} min` : `${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}${h % 24 ? ` ${h % 24} h` : ""}`;
}

export const seconds = (s: number | null) => (s === null ? "–" : s < 100 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
export const num = (n: number) => n.toLocaleString("en-GB");
export const percent = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

/** Wei to ETH without rounding small fees away. */
export function eth(wei: bigint): string {
  const s = wei.toString().padStart(19, "0");
  const frac = s.slice(-18).replace(/0+$/, "");
  return frac ? `${s.slice(0, -18)}.${frac}` : s.slice(0, -18);
}

export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
