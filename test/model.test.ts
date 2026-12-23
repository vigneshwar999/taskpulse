import { describe, expect, it } from "vitest";
import { applyEvents, board, byHour, byType, findGaps, findNoResults, fromShard, median, outcome, toShards, trend, type Task } from "../lib/model.ts";
import { decide, summarise } from "../lib/status.ts";

const T0 = 1_800_000_000;
let n = 0;
const task = (sent: number, done = 0, over: Partial<Task> = {}): Task => ({ id: `0x${(n++).toString(16)}`, who: "0xaa01", type: "t", sent, done, returned: 0, ...over });
/** One task every `gap` seconds. */
const steady = (from: number, to: number, gap: number, ok = true) => Array.from({ length: Math.floor((to - from) / gap) }, (_, i) => task(from + i * gap, ok ? from + i * gap + 20 : 0, { who: i % 2 ? "0xaa01" : "0xbb02" }));

describe("outcome", () => {
  it("waits 15 minutes before calling a task unfinished", () => {
    expect(outcome(task(T0), T0 + 899)).toBe("waiting");
    expect(outcome(task(T0), T0 + 900)).toBe("unfinished");
  });
  it("puts a result above everything else", () => expect(outcome(task(T0, T0 + 9, { returned: T0 + 99 }), T0 + 999)).toBe("finished"));
  it("shows a returned fee", () => expect(outcome(task(T0, 0, { returned: T0 + 950 }), T0 + 999)).toBe("fee-returned"));
});

describe("applyEvents", () => {
  it("handles any order, repeats, and results for tasks sent before our records", () => {
    const m = new Map<string, Task>();
    applyEvents(m, [
      { kind: "result", id: "0x1", at: T0 + 30 },
      { kind: "sent", id: "0x1", who: "0xa", type: "t", at: T0 },
      { kind: "sent", id: "0x1", who: "0xa", type: "t", at: T0 },
      { kind: "result", id: "0x1", at: T0 + 25 },
      { kind: "result", id: "0x9", at: T0 },
      { kind: "returned", ids: ["0x8"], at: T0 },
    ]);
    expect([...m.values()]).toEqual([{ id: "0x1", who: "0xa", type: "t", sent: T0, done: T0 + 25, returned: 0 }]);
  });
  it("adds a late result in a later run", () => {
    const m = new Map<string, Task>();
    applyEvents(m, [{ kind: "sent", id: "0x1", who: "0xa", type: "t", at: T0 }]);
    applyEvents(m, [{ kind: "result", id: "0x1", at: T0 + 2000 }]);
    expect(m.get("0x1")!.done).toBe(T0 + 2000);
  });
});

describe("counts", () => {
  const now = T0 + 10_000;
  const tasks = [task(T0, T0 + 10), task(T0 + 1, T0 + 31), task(T0 + 2), task(now - 60), task(T0 + 5, T0 + 9, { type: "u", who: "0xbb02" })];
  it("counts by type and leaves waiting tasks out", () => {
    expect(byType(tasks, T0, now, now)).toEqual([
      { type: "t", sent: 3, finished: 2, seconds: 20, wallets: 1 },
      { type: "u", sent: 1, finished: 1, seconds: 4, wallets: 1 },
    ]);
  });
  it("counts by hour", () => expect(byHour(tasks, now)).toEqual([[T0 - (T0 % 3600), 4, 3]]));
  it("anchors the board to the newest task, not to today", () => {
    const b = board(tasks, 86_400, now + 5 * 86_400);
    expect([b.to, b.sent]).toEqual([now - 60, 5]);
  });
  it("counts each type by day, oldest first, and leaves waiting tasks out", () => {
    const day0 = T0 - (T0 % 86_400);
    const at = day0 + 9 * 86_400 + 50_000;
    const r = trend([task(day0 - 1, day0), task(day0, day0 + 9), task(day0 + 86_400), task(at - 1000, at - 990), task(at - 60)], at);
    expect(r.from).toBe(day0);
    expect(r.types).toEqual({ t: [[1, 1], [1, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [1, 1]] });
  });
  it("finds the median", () => expect([median([]), median([3, 1, 2]), median([4, 1, 2, 3])]).toEqual([null, 2, 2.5]));
});

describe("silences", () => {
  const D = 86_400;
  it("flags a sudden silence after steady traffic, still open", () => {
    const g = findGaps(steady(T0, T0 + 2 * D, 60), T0, T0 + 2 * D + 7200);
    expect(g).toEqual([{ from: T0 + 2 * D - 60, to: null }]);
  });
  it("ignores a silence on a slow network", () => expect(findGaps(steady(T0, T0 + 2 * D, 3000), T0, T0 + 2 * D + 7200)).toEqual([]));
  it("ignores the first day, where the usual pace is not known", () => expect(findGaps(steady(T0, T0 + D / 2, 60), T0, T0 + D / 2 + 7200)).toEqual([]));
});

describe("no results", () => {
  it("needs 20 in a row", () => {
    const good = steady(T0, T0 + 3600, 60);
    const later = T0 + 20_000;
    expect(findNoResults([...good, ...steady(T0 + 3600, T0 + 3600 + 19 * 100, 100, false)], later)).toEqual([]);
    expect(findNoResults([...good, ...steady(T0 + 3600, T0 + 3600 + 20 * 100, 100, false)], later)).toEqual([{ kind: "no-results", from: T0 + 3560, to: null, tasks: 20, wallets: 2 }]);
  });
  it("does not blame Primus for one wallet", () => {
    const one = steady(T0 + 3600, T0 + 9600, 60, false).map((x) => ({ ...x, who: "0xaa01" }));
    expect(findNoResults([...steady(T0, T0 + 3600, 60), ...one], T0 + 20_000)).toEqual([]);
    expect(decide(true, summarise(one, T0, T0 + 20_000))).toBe("quiet");
  });
  it("does not blame Primus for a quick burst from many wallets", () => {
    const burst = Array.from({ length: 30 }, (_, i) => task(T0 + 4000 + i * 40, 0, { who: `0x${i}` }));
    expect(findNoResults([...steady(T0, T0 + 3600, 60), ...burst], T0 + 20_000)).toEqual([]);
  });
  it("closes at the next result", () => {
    const back = task(T0 + 9000, T0 + 9010);
    const s = findNoResults([...steady(T0, T0 + 3600, 60), ...steady(T0 + 3600, T0 + 7200, 60, false), back], T0 + 20_000);
    expect(s).toMatchObject([{ to: T0 + 9010, tasks: 60 }]);
  });
});

describe("live state", () => {
  const now = T0 + 7200;
  const good = steady(T0, T0 + 1800, 60);
  const bad = steady(T0 + 1800, T0 + 1800 + 2400, 60, false);
  const state = (accepts: boolean, tasks: Task[]) => decide(accepts, summarise(tasks, T0, now));
  it("believes the contract first", () => expect(state(false, good)).toBe("refusing"));
  it("is working when recent tasks finish", () => expect(state(true, good)).toBe("working"));
  it("is not finishing after 20 misses in a row, even if older ones worked", () => expect(state(true, [...good, ...bad])).toBe("not-finishing"));
  it("does not judge from a few tasks", () => {
    expect(state(true, bad.slice(0, 19))).toBe("quiet");
    expect(state(true, [])).toBe("quiet");
  });
  const half = (over: (i: number) => object, n = 60, gap = 60) => Array.from({ length: n }, (_, i) => task(T0 + i * gap, i % 2 ? T0 + i * gap + 20 : 0, { who: `0x${i % 14}`, type: `t${i % 10}`, ...over(i) }));
  it("is struggling when half the tasks of many wallets fail", () => expect(state(true, half(() => ({})))).toBe("struggling"));
  it("is grey, not green, when the low rate has another explanation", () => {
    expect(state(true, half(() => ({}), 40, 90))).toBe("quiet"); // too few tasks
    expect(state(true, half((i) => (i % 2 ? {} : { who: "0xone" })))).toBe("quiet"); // one wallet
    expect(state(true, half((i) => (i % 2 ? {} : { type: "one" })))).toBe("quiet"); // one task type
    expect(state(true, half(() => ({}), 60, 20))).toBe("quiet"); // one quick burst
  });
  it("does not let brand-new successes hide a low rate", () => {
    const fresh = Array.from({ length: 40 }, (_, i) => task(now - 600 + i, now - 500 + i, { who: `0x${i % 14}`, type: `t${i % 10}` }));
    expect(state(true, [...half(() => ({})), ...fresh])).toBe("struggling");
  });
  it("does not count waiting tasks as misses", () => expect(state(true, steady(now - 800, now, 20, false))).toBe("quiet"));
});

describe("shards", () => {
  it("round-trips every field", () => {
    const tasks = [task(T0, T0 + 5), task(T0 + 1, 0, { type: "", returned: T0 + 2000 }), task(T0 + 2, 0, { who: "0xbb02", type: "z" })];
    const back = [...toShards(tasks).values()].flatMap((s) => fromShard(JSON.parse(JSON.stringify(s))));
    expect(back.sort((a, b) => a.sent - b.sent)).toEqual(tasks);
  });
  it("reads one wallet whatever the letter case", () => {
    const s = toShards([task(T0, 0, { who: "0xabcd" }), task(T0, 0, { who: "0x11cd" })]).get("cd")!;
    expect(fromShard(s, "0xABCD")).toHaveLength(1);
  });
});
