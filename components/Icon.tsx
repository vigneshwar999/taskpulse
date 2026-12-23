import type { ReactNode } from "react";
import type { State } from "../lib/status.ts";

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const mark = { fill: "none", stroke: "var(--mark, #fff)", strokeWidth: 2.1 } as const;

const PATHS = {
  pulse: <path d="M2 11h4l2.4-7 3.6 12 2.3-5H18" {...line} />,
  wallet: <path d="M3 6.2h13.2v9.3H3zM3 6.2l9.6-2.7v2.7M12.6 10.9h3.6" {...line} />,
  history: <><circle cx="10" cy="10" r="7" {...line} /><path d="M10 6v4.3l2.8 1.7" {...line} /></>,
  code: <path d="M7 5.5L2.8 10 7 14.5M13 5.5l4.2 4.5-4.2 4.5" {...line} />,
  stop: <><path d="M6.6 1h6.8L19 6.6v6.8L13.4 19H6.6L1 13.4V6.6z" fill="currentColor" /><path d="M6.8 6.8l6.4 6.4m0-6.4l-6.4 6.4" {...mark} /></>,
  warn: <><path d="M10 1l9.4 17.4H.6z" fill="currentColor" /><path d="M10 7v5.4m0 1.7v2" {...mark} /></>,
  check: <><circle cx="10" cy="10" r="9.2" fill="currentColor" /><path d="M5.7 10.4l2.9 2.9 5.7-6.3" {...mark} /></>,
  ask: <><circle cx="10" cy="10" r="9.2" fill="currentColor" /><path d="M5.6 10h8.8" {...mark} /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export const STATE_ICON: Record<State, IconName> = { working: "check", struggling: "warn", refusing: "stop", "not-finishing": "warn", quiet: "ask", unknown: "ask" };

export function Icon({ name }: { name: IconName }) {
  return <svg className="ic" viewBox="0 0 20 20" aria-hidden="true">{PATHS[name]}</svg>;
}
