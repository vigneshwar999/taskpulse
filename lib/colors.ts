import type { State } from "./status.ts";

/** One colour pair for each state, used by the badge. app/globals.css has the same values. */
export const STATE_COLOR: Record<State, { back: string; ink: string }> = {
  working: { back: "#0b6b3f", ink: "#fff" },
  struggling: { back: "#f0b323", ink: "#1c1916" },
  refusing: { back: "#f25c1f", ink: "#1c1916" },
  "not-finishing": { back: "#a8400c", ink: "#fff" },
  quiet: { back: "#5b534b", ink: "#fff" },
  unknown: { back: "#5b534b", ink: "#fff" },
};
