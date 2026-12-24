"use client";
import { useEffect, useMemo, useState } from "react";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CHAINS, TASK_ABI, batchCall } from "../lib/chain.ts";
import { loadChanges, loadSummary, loadWallet, withChanges } from "../lib/data.ts";
import { MIN_SAMPLE, outcome, type Outcome, type Summary, type Task } from "../lib/model.ts";
import { NAMED_TYPES, STATE_TITLE, day, eth, inline, isAddress, moment, num, percent, seconds, taskName } from "../lib/words.ts";
import type { State } from "../lib/status.ts";
import { Icon } from "./Icon.tsx";
import { PageHead } from "./PageHead.tsx";
import { usePrimus } from "./Primus.tsx";
import { ShareCard, type Card } from "./ShareCard.tsx";
import { WalletForm } from "./WalletForm.tsx";

interface Found {
  summary: Summary;
  tasks: Task[];
  test: Task[];
  /** Task types the contract holds a result for, at any date. null when it could not be read. */
  finishedEver: Set<string> | null;
  fee: { wei: bigint; tasks: number } | null;
}

async function find(address: string): Promise<Found | null> {
  const who = address.toLowerCase() as Hex; // accept any letter case
  const [base, test] = await Promise.all([loadSummary("base"), loadSummary("base-sepolia")]);
  if (!base) return null;
  const calls = [
    encodeFunctionData({ abi: TASK_ABI, functionName: "queryBalance", args: [who, 0] }),
    ...NAMED_TYPES.map((t) => encodeFunctionData({ abi: TASK_ABI, functionName: "queryRecipientTaskResults", args: [who, t, 0n, 1n] })),
  ];
  const [tasks, testTasks, raw, recent, recentTest] = await Promise.all([
    loadWallet("base", base.base, address),
    test ? loadWallet("base-sepolia", test.base, address) : null,
    batchCall(CHAINS.base, calls).catch(() => null),
    loadChanges("base"),
    loadChanges("base-sepolia"),
  ]);
  if (!tasks) return null;
  let fee: Found["fee"] = null;
  let finishedEver: Found["finishedEver"] = null;
  if (raw?.[0]) {
    const b = decodeFunctionResult({ abi: TASK_ABI, functionName: "queryBalance", data: raw[0] });
    fee = { wei: b.toWithdraw, tasks: Number(b.toWithdrawTaskCount) };
  }
  // Use it only when every answer arrived: a missing answer must not read as "never finished".
  if (raw && raw.slice(1).every(Boolean)) {
    finishedEver = new Set(NAMED_TYPES.filter((_, i) => decodeFunctionResult({ abi: TASK_ABI, functionName: "queryRecipientTaskResults", data: raw[i + 1]! }).length > 0));
  }
  const list = withChanges({ summary: base.summary, tasks }, recent, address);
  const testList = test ? withChanges({ summary: test.summary, tasks: testTasks ?? [] }, recentTest, address).tasks : [];
  return { ...list, test: testList, finishedEver, fee };
}

const LABEL: Record<Outcome, string> = { finished: "Finished", waiting: "Waiting", unfinished: "Not finished, fee waiting", "fee-returned": "Not finished, fee returned" };

export function Wallet() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "failed" | Found>("idle");
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const read = () => {
      const a = decodeURIComponent(window.location.hash.slice(1));
      if (isAddress(a)) setAddress(a);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (!address) return;
    let on = true;
    setState("loading");
    setAll(false);
    setCopied(false);
    void find(address).then((r) => on && setState(r ?? "failed"), () => on && setState("failed"));
    return () => { on = false; };
  }, [address]);

  const go = (a: string) => { window.history.replaceState(null, "", `#${a}`); setAddress(a); };
  const f = typeof state === "object" ? state : null;
  const primus = usePrimus().live.base?.state;

  return (
    <PageHead title="Your Primus tasks">
      <section className="card"><WalletForm value={address} onGo={go} /></section>
      <div className="stack" aria-live="polite">
        {state === "idle" && <p>Enter an address to see its tasks, which ones finished, and any fee waiting to be returned.</p>}
        {state === "loading" && <p role="status">Reading the blockchain…</p>}
        {state === "failed" && <p role="alert">The records did not load. Nothing is wrong with your wallet. Try again in a minute.</p>}
        {f && <Result f={f} primus={primus} all={all} showAll={() => setAll(true)} copied={copied} copy={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))} />}
      </div>
    </PageHead>
  );
}

function Result({ f, primus, all, showAll, copied, copy }: { f: Found; primus?: State; all: boolean; showAll: () => void; copied: boolean; copy: () => void }) {
  const now = f.summary.coverage.to;
  const done = f.tasks.filter((t) => t.done).length;
  const since = day(f.summary.coverage.from);
  const rates = new Map(f.summary.boards["7d"].types.map((t) => [t.type, t]));
  const tried = new Set(f.tasks.map((t) => t.type));
  const doneHere = new Set(f.tasks.filter((t) => t.done).map((t) => t.type));
  const finished = (type: string) => f.finishedEver?.has(type) || doneHere.has(type);
  const list = NAMED_TYPES.map((type) => ({ type, stat: rates.get(type), state: finished(type) ? 2 : tried.has(type) ? 1 : 0 }));
  const rate = (s: (typeof list)[number]) => (s.stat && s.stat.sent >= MIN_SAMPLE ? s.stat.finished / s.stat.sent : -1);
  const left = list.filter((t) => t.state < 2).sort((a, b) => rate(b) - rate(a));
  const have = list.filter((t) => t.state === 2);
  const recent = [...f.tasks].sort((a, b) => b.sent - a.sent);
  const shown = all ? recent : recent.slice(0, 12);
  const card = useMemo<Card>(() => ({ done, sent: f.tasks.length, types: have.length, allTypes: NAMED_TYPES.length, since, date: day(now) }), [done, f.tasks.length, have.length, since, now]);

  return (
    <>
      <div className="figures">
        <div className="tile"><strong>{done} of {f.tasks.length}</strong><span>tasks finished on Base since {since}</span></div>
        <div className="tile"><strong>{f.finishedEver ? `${have.length} of ${NAMED_TYPES.length}` : "–"}</strong><span>{f.finishedEver ? "named task types finished, at any date" : "Task types could not be read just now"}</span></div>
        <div className="tile"><strong>{f.fee ? `${eth(f.fee.wei)} ETH` : "–"}</strong><span>{!f.fee ? "Waiting fees could not be read just now" : f.fee.tasks ? `in fees waiting, from ${f.fee.tasks} unfinished task${f.fee.tasks === 1 ? "" : "s"}` : "in fees waiting. Nothing to take back"}</span></div>
      </div>
      {f.fee && f.fee.tasks > 0 && <p className="note">Primus’s own <a href="https://points.primuslabs.xyz/">points site</a> has a “Refund Task Fee” button for expired tasks. TaskPulse only shows the amount and never asks you to sign anything.</p>}
      <p><button type="button" className="plain" onClick={copy}>{copied ? "Link copied" : "Copy link to this page"}</button></p>

      {f.tasks.length === 0 && <p className="empty">We found no tasks from this address on Base since {since}. Older tasks are outside our records.</p>}

      {f.finishedEver && (
        <section className="card">
          <h2>{left.length ? "Not finished yet" : "Every named task type is finished"}</h2>
          {left.length > 0 && (primus === "refusing" || primus === "not-finishing") && <p className={`hold ${primus}`} role="note"><Icon name="stop" /><span><b>{STATE_TITLE[primus]} on Base right now.</b> Wait until it is back before you try any of these.</span></p>}
          {left.length > 0 && primus === "struggling" && <p className="hold struggling" role="note"><Icon name="warn" /><span><b>{STATE_TITLE.struggling} on Base right now.</b> A task may fail even if you do everything right, and you would have to claim its fee back. Waiting is safer.</span></p>}
          {left.length > 0 && <p>Ordered by how often each task finished for everyone in the last active 7 days. Do only the ones that fit you: some need an account or activity you may not have.</p>}
          <ul className="todo">
            {left.map((t) => {
              const n = taskName(t.type);
              return (
                <li key={t.type}>
                  <div><b>{n.app}</b> <span>{n.task}</span></div>
                  <span>{!t.stat ? "Nobody sent this in the last active 7 days" : rate(t) < 0 ? "Not enough data" : `${percent(t.stat!.finished, t.stat!.sent)}% finished, about ${seconds(t.stat!.seconds)}`}</span>
                  <em>{t.state === 1 ? "You tried this" : ""}</em>
                </li>
              );
            })}
          </ul>
          {have.length > 0 && <p className="note"><b>Finished:</b> {have.map((t) => inline(t.type)).join(", ")}.</p>}
        </section>
      )}

      {f.finishedEver && have.length > 0 && <ShareCard card={card} />}

      {f.tasks.length > 0 && (
        <section className="card">
          <h2>Your tasks on Base</h2>
          <table className="board mine">
            <thead><tr><th>Task</th><th>Sent</th><th>Result</th></tr></thead>
            <tbody>
              {shown.map((t) => {
                const n = taskName(t.type);
                const o = outcome(t, now);
                return <tr key={t.id}><td><b>{n.app}</b> <span>{n.task}</span></td><td>{moment(t.sent)}</td><td className={o}>{LABEL[o]}{t.done ? ` in ${seconds(Math.max(1, t.done - t.sent))}` : ""}</td></tr>;
              })}
            </tbody>
          </table>
          {recent.length > shown.length && <button type="button" className="plain" onClick={showAll}>Show all {num(recent.length)} tasks</button>}
          <p className="note">Task list as of {moment(now)}. Fees and finished types are read live.</p>
        </section>
      )}
      {f.test.length > 0 && <p className="note">On the Base Sepolia test network, this address sent {num(f.test.length)} tasks since {since} and {num(f.test.filter((t) => t.done).length)} finished.</p>}
      <p className="note">To look this up, your browser asks a public blockchain server (PublicNode) and downloads a file shared by about 1 in 256 wallets. We don’t record the address.</p>
    </>
  );
}
