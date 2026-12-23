import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromShard, findNoResults, type Shard, type Task } from "../lib/model.ts";
import { confirmRefusals, type Ask } from "../lib/refusals.ts";
import { decide, summarise } from "../lib/status.ts";

const T0 = 1_800_000_000;
const DAY = 86_400;
let n = 0;
const steady = (from: number, to: number): Task[] =>
  Array.from({ length: Math.floor((to - from) / 60) }, (_, i) => ({ id: `r${n++}`, who: i % 2 ? "0xa" : "0xb", type: "t", sent: from + i * 60, done: from + i * 60 + 20, returned: 0 }));

/** A pretend chain with 5 blocks a second that refuses between two moments. */
const chain = (from: number, to: number): Ask => ({
  accepts: async (b) => { const t = T0 + b / 5; return t < from || t >= to; },
  blockAt: async (t) => (t - T0) * 5,
  timeOf: async (b) => Math.floor(T0 + b / 5),
});

describe("a refusal, then recovery", () => {
  const stopAt = T0 + 2 * DAY + 37;
  const backAt = stopAt + 6 * 3600;
  const before = steady(T0, T0 + 2 * DAY);

  it("opens at the exact second, stays open, then closes", async () => {
    const during = await confirmRefusals(before, T0, stopAt + 7200, null, chain(stopAt, backAt));
    expect(during.stops).toEqual([{ kind: "refusing", from: stopAt, to: null, tasks: 0, wallets: 0 }]);

    // Back, but nobody has sent a task yet.
    const back = await confirmRefusals(before, T0, backAt + 600, during, chain(stopAt, backAt));
    expect(back.stops).toEqual([{ kind: "refusing", from: stopAt, to: backAt, tasks: 0, wallets: 0 }]);

    // Tasks flow again: still one closed stop.
    const later = await confirmRefusals([...before, ...steady(backAt + 900, backAt + DAY)], T0, backAt + DAY, back, chain(stopAt, backAt));
    expect(later.stops).toEqual(back.stops);
  });
  it("closes a stop when tasks resumed between two runs", async () => {
    const during = { stops: [{ kind: "refusing" as const, from: stopAt, to: null, tasks: 0, wallets: 0 }], quiet: [] };
    const r = await confirmRefusals([...before, ...steady(backAt + 900, backAt + DAY)], T0, backAt + DAY, during, chain(stopAt, backAt));
    expect(r.stops).toEqual([{ kind: "refusing", from: stopAt, to: backAt, tasks: 0, wallets: 0 }]);
  });
  it("sets aside a silence when the contract was accepting", async () => {
    const r = await confirmRefusals([...before, ...steady(backAt, backAt + DAY)], T0, backAt + DAY, null, chain(0, 0));
    expect([r.stops, r.quiet.length]).toEqual([[], 1]);
  });
  it("keeps a known stop, and invents none, when the chain cannot be read", async () => {
    const broken: Ask = { ...chain(0, 0), blockAt: async () => { throw new Error("pruned"); } };
    const known = { kind: "refusing" as const, from: stopAt, to: null, tasks: 0, wallets: 0 };
    expect((await confirmRefusals(before, T0, backAt, { stops: [known], quiet: [] }, broken)).stops).toEqual([known]);
    expect((await confirmRefusals(before, T0, backAt, null, broken)).stops).toEqual([]);
  });
});

describe("real Base records, as they stood on 21 December 2026", () => {
  const dir = "public/data/base/wallets";
  const all = readdirSync(dir).flatMap((f) => fromShard(JSON.parse(readFileSync(`${dir}/${f}`, "utf8")) as Shard));
  const asOf = (t: number) => all.filter((x) => x.sent <= t).map((x) => (x.done > t ? { ...x, done: 0 } : x));

  const at = (day: number, hour: number, minute = 30) => {
    const now = Date.UTC(2026, 11, day, hour, minute) / 1000;
    for (const span of [2_000, 10_000]) {
      const r = summarise(asOf(now).filter((t) => t.sent > now - span), now - span, now);
      if (span === 10_000 || (r.sent >= 20 && r.finished >= r.sent * 0.75)) return decide(true, r);
    }
  };
  it("reads as working before the trouble, on 21 December until 16:00", () => {
    for (let h = 0; h < 16; h++) expect([h, at(21, h)]).toEqual([h, "working"]);
  });
  it("reads as struggling that night, when about half the tasks finished", () => {
    const night = [[21, 19], [21, 20], [21, 21], [21, 22], [21, 23], [22, 0], [22, 1], [22, 2]].map(([d, h]) => at(d!, h!));
    expect(night.filter((s) => s === "struggling").length).toBeGreaterThanOrEqual(6);
    expect(night).not.toContain("working");
  });
  it("reads as working again by 10:30 on 22 December", () => expect(at(22, 10)).toBe("working"));
  it("shows no stop on that day", () => {
    const now = Date.UTC(2026, 11, 21, 12) / 1000;
    expect(findNoResults(asOf(now), now)).toEqual([]);
  });
});
