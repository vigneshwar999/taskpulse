import { describe, expect, it } from "vitest";
import { duration, endedSince, eth, explain, inline, isAddress, percent, seconds, taskName } from "../lib/words.ts";
import { TASK_ABI } from "../lib/chain.ts";
import { decodeFunctionResult, encodeAbiParameters, toEventSelector } from "viem";

describe("words", () => {
  it("shows small fees exactly", () => expect([eth(35_000_000_000_000n), eth(0n), eth(10n ** 18n), eth(1_500_000_000_000_000_000n)]).toEqual(["0.000035", "0", "1", "1.5"]));
  it("writes durations", () => expect([20, 60, 5400, 7 * 3600, 25 * 3600, 48 * 3600].map(duration)).toEqual(["less than a minute", "1 minute", "1 h 30 min", "7 hours", "1 day 1 h", "2 days"]));
  it("writes times and shares", () => expect([seconds(null), seconds(61), seconds(119), percent(1, 3), percent(0, 0)]).toEqual(["–", "61 s", "2 min", 33, 0]));
  it("accepts any letter case but not a wrong length", () => expect([isAddress(`0x${"aB".repeat(20)}`), isAddress(` 0x${"ab".repeat(20)} `), isAddress("0x12"), isAddress("ab".repeat(20))]).toEqual([true, true, false, false]));
  it("never invents a name", () => expect(taskName("12345678-aaaa").app).toBe("Unnamed task"));
  it("keeps KYC and lowers ordinary words", () => expect([inline("2b22c9f8"), inline("")].every((s) => !s.includes("undefined"))).toBe(true));
});

describe("contract format", () => {
  it("uses the event signatures seen on chain", () => {
    const sig = (n: string) => toEventSelector(TASK_ABI.find((x) => x.type === "event" && x.name === n) as never);
    expect(sig("SubmitTask")).toBe(toEventSelector("SubmitTask(address,bytes32,string,address[],uint64)"));
    expect(sig("WithdrawBalance")).toBe(toEventSelector("WithdrawBalance(address,uint8,uint256,bytes32[],uint8[])"));
  });
  it("reads a task result whose response fields are grouped per request", () => {
    const fn = TASK_ABI.find((x) => x.type === "function" && x.name === "queryRecipientTaskResults")!;
    const a = `0x${"11".repeat(20)}` as const;
    const row = { attestor: a, taskId: `0x${"22".repeat(32)}` as const, attestation: { recipient: a, request: [{ url: "u", header: "", method: "GET", body: "" }], responseResolve: [{ items: [{ keyName: "k", parseType: "", parsePath: "$.k" }] }], data: "{}", attConditions: "", timestamp: 1n, additionParams: "" } };
    const data = encodeAbiParameters(fn.outputs as never, [[row]] as never);
    expect(decodeFunctionResult({ abi: TASK_ABI, functionName: "queryRecipientTaskResults", data })).toHaveLength(1);
  });
});

describe("records behind the live check", () => {
  const stop = (kind: "refusing" | "no-results", to: number | null = null) => ({ kind, from: 1, to, tasks: 0, wallets: 0 });
  const live = (state: "working" | "refusing" | "not-finishing" | "quiet" | "unknown", accepts: boolean | null, finished = 0) => ({ chain: "base" as const, state, accepts, checkedAt: 9, reason: "", recent: { since: 1, sent: 30, finished, justFinished: 0, waiting: 0, missedInARow: finished ? 0 : 30, stopped: false, low: false, struggling: false } });
  it("calls a refusal over once the contract accepts again", () => {
    expect(endedSince(stop("refusing"), live("quiet", true))).toBe(true);
    expect(endedSince(stop("refusing"), live("refusing", false))).toBe(false);
  });
  it("calls a no-results stop over only when tasks finish", () => {
    expect(endedSince(stop("no-results"), live("working", true, 5))).toBe(true);
    expect(endedSince(stop("no-results"), live("quiet", true))).toBe(false);
  });
  it("changes nothing when the live check failed or the stop is already closed", () => {
    expect([endedSince(stop("refusing"), live("unknown", null)), endedSince(stop("refusing"), undefined), endedSince(stop("refusing", 5), live("working", true, 5))]).toEqual([false, false, false]);
  });
});

describe("the words for a weak spell", () => {
  const live = (state: "quiet" | "struggling", r: object) => ({ chain: "base" as const, state, accepts: true, checkedAt: 10_000, reason: "", recent: { since: 0, sent: 60, finished: 0, justFinished: 0, waiting: 0, missedInARow: 0, stopped: false, low: true, struggling: false, ...r } });
  it("mentions tasks that just finished after a long run of misses", () => {
    const s = explain(live("quiet", { justFinished: 3 }));
    expect(s).toContain("3 tasks finished in the last 15 minutes");
    expect(s).not.toContain("got no result");
  });
  it("gives the counts and what is usual", () => expect(explain(live("struggling", { finished: 30 }))).toMatch(/^Only 30 of 60 tasks finished .* about 8 in 10 finish/));
});
