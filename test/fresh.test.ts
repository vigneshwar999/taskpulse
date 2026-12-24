import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadChanges, newest, withChanges, type Changes } from "../lib/data.ts";
import { DATA_VERSION, fromShard, pack, type Summary, type Task } from "../lib/model.ts";

const T0 = 1_800_000_000;
const task = (id: string, who: string, sent: number, done = 0): Task => ({ id, who, type: "t", sent, done, returned: 0 });
const summary = (to: number, over: object = {}) => ({ version: DATA_VERSION, coverage: { fromBlock: 0, toBlock: to, from: 0, to }, counter: { start: 0, end: 0, read: 0 }, stops: [], ...over }) as unknown as Summary;

const advance = vi.hoisted(() => vi.fn());
vi.mock("../lib/advance.ts", () => ({ advance }));

describe("the site refreshing its own figures", () => {
  const old = [task("a", "0xaa", T0 - 50, T0 - 40), task("b", "0xbb", T0 - 30)];
  let file: object | null;
  let asked: number;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ now: (T0 + 1000) * 1000 });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    file = { summary: summary(T0), tasks: pack(old) };
    asked = 0;
    advance.mockReset();
    vi.stubGlobal("fetch", async () => { asked++; return file ? Response.json(file) : new Response("", { status: 404 }); });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const later = (to: number, extra: Task[] = []) => async (_: string, held: { tasks: Map<string, Task> }) => ({ summary: summary(to), tasks: new Map([...held.tasks, ...extra.map((t) => [t.id, t] as const)]) });

  it("continues from the published file, once for many visitors", async () => {
    const { fresh, changes } = await import("../lib/fresh.ts");
    advance.mockImplementation(later(T0 + 990, [{ ...old[1]!, done: T0 + 5 }, task("c", "0xcc", T0 + 900)]));
    const all = await Promise.all([fresh("base"), fresh("base"), fresh("base")]);
    expect([asked, advance.mock.calls.length, all[0]!.ok]).toEqual([1, 1, true]);
    const c = changes(all[0]!.held);
    expect([c.from, c.summary.coverage.to, fromShard(c.tasks).map((t) => t.id).sort()]).toEqual([T0, T0 + 990, ["b", "c"]]);
    await fresh("base"); // still new enough
    expect([asked, advance.mock.calls.length]).toEqual([1, 1]);
  });
  it("goes on from memory, and keeps its progress when the published file is behind", async () => {
    const { fresh } = await import("../lib/fresh.ts");
    advance.mockImplementation(later(T0 + 990));
    await fresh("base");
    vi.setSystemTime((T0 + 1000 + 3700) * 1000);
    advance.mockImplementation(later(T0 + 4690));
    await fresh("base");
    expect(asked).toBe(2);
    expect(advance.mock.calls[1]![1].summary.coverage.to).toBe(T0 + 990);
  });
  it("gives the last good figures when the chain cannot be read", async () => {
    const { fresh } = await import("../lib/fresh.ts");
    advance.mockRejectedValue(new Error("no server answered"));
    const r = await fresh("base");
    expect([r.ok, r.held.summary.coverage.to]).toEqual([false, T0]);
  });
  it("answers with an error, not with wrong figures, when there is nothing to continue from", async () => {
    const { answer } = await import("../lib/fresh.ts");
    file = null;
    expect((await answer("base", ["base"], (h) => h.summary)).status).toBe(503);
    file = { summary: summary(T0, { version: DATA_VERSION + 1 }), tasks: pack(old) };
    expect((await answer("base", ["base"], (h) => h.summary)).status).toBe(503);
    expect((await answer("other", ["base"], (h) => h.summary)).status).toBe(404);
    expect(advance).not.toHaveBeenCalled();
  });
});

describe("adding new tasks to a wallet's list", () => {
  const list = { summary: summary(T0), tasks: [task("a", "0xaa", T0 - 50), task("b", "0xaa", T0 - 30, T0 - 20)] };
  const c = (from: number, to = T0 + 900): Changes => ({ from, summary: summary(to), tasks: pack([task("a", "0xaa", T0 - 50, T0 + 9), task("n", "0xaa", T0 + 100), task("x", "0xbb", T0 + 100)]) });
  it("updates and adds only this wallet's tasks", () => {
    const r = withChanges(list, c(T0 - 60), "0xAA");
    expect(r.tasks.map((t) => [t.id, t.done])).toEqual([["a", T0 + 9], ["b", T0 - 20], ["n", 0]]);
    expect(r.summary.coverage.to).toBe(T0 + 900);
  });
  it("changes nothing when something could be missing, or when there is nothing newer", () => {
    expect(withChanges(list, c(T0 + 1), "0xaa")).toBe(list);
    expect(withChanges(list, c(T0 - 60, T0), "0xaa")).toBe(list);
    expect(withChanges(list, null, "0xaa")).toBe(list);
  });
  it("picks the newer of two summaries", () => {
    const [a, b] = [summary(1), summary(2)];
    expect([newest(a, b), newest(b, a), newest(null, a), newest(a, undefined), newest(null, null)]).toEqual([b, b, a, a, null]);
  });
  it("never puts an address in the request", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => { urls.push(u); return new Response("", { status: 503 }); });
    expect(await loadChanges("base")).toBeNull();
    expect(urls).toEqual(["/api/fresh/base/tasks"]);
    vi.unstubAllGlobals();
  });
});
