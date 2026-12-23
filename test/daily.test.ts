import { describe, expect, it } from "vitest";
import { daily, scaleStep } from "../lib/daily.ts";
import type { Summary } from "../lib/model.ts";

const D = 86_400;
const day0 = Date.UTC(2026, 11, 20) / 1000;
const make = (over: Partial<Summary>) => ({ hours: [], stops: [], coverage: { fromBlock: 0, toBlock: 0, from: 0, to: day0 + 9 * D }, ...over }) as unknown as Summary;

describe("the daily chart", () => {
  it("adds hours into UTC days and ends today", () => {
    const s = make({ hours: [[day0 - 3600, 9, 9], [day0, 5, 3], [day0 + 23 * 3600, 2, 1], [day0 + D, 4, 4]] });
    expect(daily(s, day0 + D + 100, 2).map((r) => [r.from, r.sent, r.finished, r.stopped])).toEqual([[day0, 7, 4, false], [day0 + D, 4, 4, false]]);
  });
  it("marks a day as stopped only when nothing was sent and the contract refused", () => {
    const stop = { kind: "refusing" as const, from: day0 + D / 2, to: null, tasks: 0, wallets: 0 };
    const hours: Summary["hours"] = [[day0, 5, 3]];
    const now = day0 + 2 * D + 100;
    expect(daily(make({ hours, stops: [stop] }), now, 4).map((r) => r.stopped)).toEqual([false, false, true, true]);
    expect(daily(make({ hours, stops: [{ ...stop, kind: "no-results" }] }), now, 4).some((r) => r.stopped)).toBe(false);
    expect(daily(make({ hours, stops: [{ ...stop, to: day0 + D + 60 }] }), now, 4).map((r) => r.stopped)).toEqual([false, false, true, false]);
  });
  it("follows the live check for a day the records do not fully cover", () => {
    const s = make({ hours: [[day0, 5, 3]], stops: [{ kind: "refusing", from: day0 + D / 2, to: null, tasks: 0, wallets: 0 }], coverage: { fromBlock: 0, toBlock: 0, from: 0, to: day0 + 2 * D + 60 } });
    const now = day0 + 2 * D + 1000;
    const stopped = (live?: Parameters<typeof daily>[3]) => daily(s, now, 3, live).map((r) => r.stopped);
    expect(stopped("refusing")).toEqual([false, true, true]);
    expect(stopped()).toEqual([false, true, true]);
    expect(stopped("unknown")).toEqual([false, true, true]);
    expect(stopped("working")).toEqual([false, true, false]);
    expect(stopped("quiet")).toEqual([false, true, false]);
    expect(daily(s, now, 3).map((r) => r.open)).toEqual([false, false, true]);
  });
  it("picks round steps that fit the tallest bar", () => {
    expect([1, 3, 7, 326, 680, 2513, 30_001].map(scaleStep)).toEqual([1, 1, 3, 150, 250, 1000, 15_000]);
    for (const m of [1, 7, 99, 326, 2513, 30_001]) expect(scaleStep(m) * 3).toBeGreaterThanOrEqual(m);
  });
});
