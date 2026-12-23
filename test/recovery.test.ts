import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromShard, findNoResults, type Shard, type Task } from "../lib/model.ts";
import { confirmRefusals, type Ask } from "../lib/refusals.ts";
import { MAX_LOG_RANGE, type ChainEvent } from "../lib/chain.ts";
import { MAX_BRIDGE, decide, stopStillOpen, summarise } from "../lib/status.ts";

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

describe("a no-results stop that only one wallet still tests", () => {
  const now = T0 + 9000;
  const one = (sent: number, done = 0): Task => ({ id: `o${n++}`, who: "0xa", type: "t", sent, done, returned: 0 });
  const missed = Array.from({ length: 73 }, (_, i) => one(T0 + i * 100));
  const records = (to: number | null, toBlock = 100_000) => ({ stops: [{ kind: "no-results" as const, from: T0 - DAY, to, tasks: 749, wallets: 5 }], coverage: { fromBlock: 0, toBlock, from: 0, to: 0 } });
  const reader = (evs: ChainEvent[] = []) => { const calls: [number, number][] = []; return { calls, read: async (a: number, b: number) => { calls.push([a, b]); return evs; } }; };

  it("is grey without records and a stop with them", () => {
    const r = summarise(missed, T0, now);
    expect([r.stopped, decide(true, r), decide(true, r, true)]).toEqual([false, "quiet", "not-finishing"]);
  });
  it("ends as soon as one task finishes, and says nothing when nobody tries", () => {
    expect(decide(true, summarise([...missed, one(now - 60, now - 30)], T0, now), true)).not.toBe("not-finishing");
    expect(decide(true, summarise([], T0, now), true)).toBe("quiet");
    expect(decide(false, summarise(missed, T0, now), true)).toBe("refusing");
  });
  it("needs an open stop in the records", async () => {
    expect(await stopStillOpen(null, 100_000, reader().read)).toBe(false);
    expect(await stopStillOpen(records(T0), 100_000, reader().read)).toBe(false);
    expect(await stopStillOpen(records(null), 90_000, reader().read)).toBe(true);
  });
  it("reads every block between old records and the live check, once", async () => {
    const r = reader();
    expect(await stopStillOpen(records(null), 220_001, r.read)).toBe(true);
    expect(r.calls).toEqual([[100_001, 150_000], [150_001, 200_000], [200_001, 220_000]]);
    const again = reader();
    await stopStillOpen(records(null), 220_300, again.read, 270_000);
    expect(again.calls).toEqual([]);
  });
  it("gives up when a result is found in between, or the gap is too long", async () => {
    expect(await stopStillOpen(records(null), 120_000, reader([{ kind: "result", id: "0x1", at: T0 }]).read)).toBe(false);
    const far = reader();
    expect(await stopStillOpen(records(null), 100_002 + MAX_BRIDGE * MAX_LOG_RANGE, far.read)).toBe(false);
    expect(far.calls).toEqual([]);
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
