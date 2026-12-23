import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromShard, isSettled, type Shard, type Summary, type Task } from "../lib/model.ts";

/** Checks the data files shipped with the site, not made-up examples. */
describe.each(["base", "base-sepolia"])("shipped data: %s", (chain) => {
  const dir = `public/data/${chain}`;
  const s = JSON.parse(readFileSync(`${dir}/summary.json`, "utf8")) as Summary;
  const files = readdirSync(`${dir}/wallets`);
  const tasks: Task[] = files.flatMap((f) => fromShard(JSON.parse(readFileSync(`${dir}/wallets/${f}`, "utf8")) as Shard));

  it("has every wallet group", () => expect(files).toHaveLength(256));
  it("matches the contract's own counter", () => {
    expect(tasks).toHaveLength(s.counter.end - s.counter.start);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
  });
  it("adds up: hours, board and wallet files agree", () => {
    const settled = tasks.filter((t) => isSettled(t, s.coverage.to));
    expect(s.hours.reduce((a, h) => a + h[1], 0)).toBe(settled.length);
    expect(s.hours.reduce((a, h) => a + h[2], 0)).toBe(settled.filter((t) => t.done).length);
    const t = s.trend!;
    const recent = settled.filter((x) => x.sent >= t.from);
    expect(Object.values(t.types).flat().reduce((a, d) => a + d[0], 0)).toBe(recent.length);
    expect(Object.values(t.types).flat().reduce((a, d) => a + d[1], 0)).toBe(recent.filter((x) => x.done).length);
    for (const b of Object.values(s.boards)) expect(b.types.reduce((a, t) => a + t.sent, 0)).toBe(b.sent);
  });
  it("has no result before its task", () => expect(tasks.filter((t) => t.done && t.done < t.sent - 2)).toEqual([]));
});

describe("the stop of 22 December 2026 on Base", () => {
  const s = JSON.parse(readFileSync("public/data/base/summary.json", "utf8")) as Summary;
  it("is found, and starts within a minute of the last task", () => {
    const stop = s.stops.find((x) => x.kind === "refusing" && Math.abs(x.from - Date.UTC(2026, 11, 22, 12, 36, 48) / 1000) < 60);
    expect(stop).toBeDefined();
  });
  it("is the only refusal: quiet hours were checked and set aside", () => {
    expect(s.stops.filter((x) => x.kind === "refusing" && x.from < Date.UTC(2026, 11, 23) / 1000)).toHaveLength(1);
    expect(s.quiet.length).toBeGreaterThan(0);
  });
});

describe("Base Sepolia history", () => {
  const s = JSON.parse(readFileSync("public/data/base-sepolia/summary.json", "utf8")) as Summary;
  it("has the 22 December stop, and not the script burst of 1 December", () => {
    expect(s.stops.filter((x) => x.from < Date.UTC(2026, 11, 23) / 1000).map((x) => [x.kind, new Date(x.from * 1000).toISOString()])).toEqual([["no-results", "2026-12-22T12:53:36.000Z"]]);
  });
});
