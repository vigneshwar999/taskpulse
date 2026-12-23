import { decodeEventLog, decodeFunctionResult, encodeFunctionData, parseAbi, toHex, zeroAddress, type Hex } from "viem";

export type ChainKey = "base" | "base-sepolia";

export interface ChainInfo {
  key: ChainKey;
  name: string;
  note: string;
  rpcs: string[];
  tasks: Hex;
  explorer: string;
}

/** Primus's own task contracts. Addresses come from the published Primus SDK. */
export const CHAINS: Record<ChainKey, ChainInfo> = {
  base: {
    key: "base",
    name: "Base",
    note: "Where the points tasks run",
    rpcs: ["https://base-rpc.publicnode.com", "https://mainnet.base.org"],
    tasks: "0x151cb5eD5D10A42B607bB172B27BDF6F884b9707",
    explorer: "https://basescan.org",
  },
  "base-sepolia": {
    key: "base-sepolia",
    name: "Base Sepolia",
    note: "Test network used by builders",
    rpcs: ["https://base-sepolia-rpc.publicnode.com", "https://sepolia.base.org"],
    tasks: "0xC02234058caEaA9416506eABf6Ef3122fCA939E8",
    explorer: "https://sepolia.basescan.org",
  },
};

export const CHAIN_KEYS = Object.keys(CHAINS) as ChainKey[];

export const TASK_ABI = parseAbi([
  "event SubmitTask(address indexed submitter, bytes32 taskId, string templateId, address[] attestors, uint64 submittedAt)",
  "event ReportResult(address indexed attestor, bytes32 taskId, address user, uint8 tokenSymbol, uint256 primusFee, uint256 attestorFee)",
  "event WithdrawBalance(address indexed user, uint8 tokenSymbol, uint256 amount, bytes32[] settledTaskIds, uint8[] taskStatuses)",
  "struct Req { string url; string header; string method; string body; }",
  "struct Res { string keyName; string parseType; string parsePath; }",
  "struct ResGroup { Res[] items; }",
  "struct Att { address recipient; Req[] request; ResGroup[] responseResolve; string data; string attConditions; uint64 timestamp; string additionParams; }",
  "struct TaskResult { address attestor; bytes32 taskId; Att attestation; }",
  "struct Balance { uint8 tokenSymbol; uint256 toWithdraw; uint256 toLock; uint256 toWithdrawTaskCount; uint256 toLockTaskCount; }",
  "struct FeeInfo { uint256 primusFee; uint256 attestorFee; uint256 settledAt; }",
  "function taskCount() view returns (uint256)",
  "function taskTimeout() view returns (uint64)",
  "function queryBalance(address user, uint8 tokenSymbol) view returns (Balance)",
  "function queryLatestFeeInfo(uint8 tokenSymbol) view returns (FeeInfo)",
  "function queryRecipientTaskResults(address recipient, string templateId, uint256 offset, uint256 limit) view returns (TaskResult[])",
  "function submitTask(address sender, string templateId, uint256 attestorCount, uint8 tokenSymbol, address callback) payable returns (bytes32)",
]);

export class RpcError extends Error {
  readonly kind: "refused" | "transport";
  constructor(kind: "refused" | "transport", message: string) {
    super(message);
    this.kind = kind;
  }
}

interface RpcReply {
  id?: number;
  result?: unknown;
  error?: { code?: number; message?: string };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A node that answers "execution reverted" has answered. Anything else is a connection problem. */
function toError(e: { message?: string }): RpcError {
  const message = e.message ?? "unknown error";
  return new RpcError(/revert/i.test(message) ? "refused" : "transport", message);
}

async function post(url: string, body: unknown, timeoutMs: number): Promise<RpcReply | RpcReply[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new RpcError("transport", `HTTP ${res.status}`);
  return (await res.json()) as RpcReply | RpcReply[];
}

export async function rpc<T>(chain: ChainInfo, method: string, params: unknown[], timeoutMs = 12_000): Promise<T> {
  let last: RpcError = new RpcError("transport", "no server answered");
  for (let i = 0; i < chain.rpcs.length * 2; i++) {
    const url = chain.rpcs[i % chain.rpcs.length]!;
    try {
      const reply = (await post(url, { jsonrpc: "2.0", id: 1, method, params }, timeoutMs)) as RpcReply;
      if (reply.error) throw toError(reply.error);
      if (reply.result === undefined || reply.result === null) throw new RpcError("transport", "empty reply");
      return reply.result as T;
    } catch (e) {
      last = e instanceof RpcError ? e : new RpcError("transport", e instanceof Error ? e.message : String(e));
      if (last.kind === "refused") throw last;
      await wait(250 * (i + 1));
    }
  }
  throw last;
}

/** Several read-only calls in one request. Failed items come back as null. */
export async function batchCall(chain: ChainInfo, datas: Hex[]): Promise<(Hex | null)[]> {
  const body = datas.map((data, id) => ({ jsonrpc: "2.0", id, method: "eth_call", params: [{ to: chain.tasks, data }, "latest"] }));
  let last: unknown;
  for (const url of chain.rpcs) {
    try {
      const replies = await post(url, body, 15_000);
      if (!Array.isArray(replies)) throw new RpcError("transport", "batch not accepted");
      const out: (Hex | null)[] = datas.map(() => null);
      for (const r of replies) if (typeof r.id === "number" && r.result) out[r.id] = r.result as Hex;
      return out;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function headBlock(chain: ChainInfo): Promise<{ number: number; time: number }> {
  const b = await rpc<{ number: Hex; timestamp: Hex }>(chain, "eth_getBlockByNumber", ["latest", false]);
  return { number: Number(b.number), time: Number(b.timestamp) };
}

export async function blockTime(chain: ChainInfo, n: number): Promise<number> {
  const b = await rpc<{ timestamp: Hex }>(chain, "eth_getBlockByNumber", [toHex(n), false]);
  return Number(b.timestamp);
}

export async function taskCount(chain: ChainInfo, block: number | "latest" = "latest"): Promise<number> {
  const data = encodeFunctionData({ abi: TASK_ABI, functionName: "taskCount" });
  const r = await rpc<Hex>(chain, "eth_call", [{ to: chain.tasks, data }, block === "latest" ? block : toHex(block)]);
  return Number(decodeFunctionResult({ abi: TASK_ABI, functionName: "taskCount", data: r }));
}

/** The public servers accept at most this many blocks in one log request. */
export const MAX_LOG_RANGE = 50_000;

export type ChainEvent =
  | { kind: "sent"; id: Hex; who: string; type: string; at: number }
  | { kind: "result"; id: Hex; at: number }
  | { kind: "returned"; ids: Hex[]; at: number };

interface RawLog {
  topics: [Hex, ...Hex[]];
  data: Hex;
  blockNumber: Hex;
  blockTimestamp?: Hex;
}

export async function events(chain: ChainInfo, from: number, to: number): Promise<ChainEvent[]> {
  const logs = await rpc<RawLog[]>(chain, "eth_getLogs", [{ address: chain.tasks, fromBlock: toHex(from), toBlock: toHex(to) }], 30_000);
  const out: ChainEvent[] = [];
  const times = new Map<string, number>();
  for (const l of logs) {
    let ev;
    try {
      ev = decodeEventLog({ abi: TASK_ABI, topics: l.topics, data: l.data });
    } catch {
      continue; // an event we do not use
    }
    if (ev.eventName === "SubmitTask") {
      out.push({ kind: "sent", id: ev.args.taskId, who: ev.args.submitter.toLowerCase(), type: ev.args.templateId, at: Number(ev.args.submittedAt) });
      continue;
    }
    let at = l.blockTimestamp ? Number(l.blockTimestamp) : times.get(l.blockNumber);
    if (at === undefined) {
      at = await blockTime(chain, Number(l.blockNumber));
      times.set(l.blockNumber, at);
    }
    if (ev.eventName === "ReportResult") out.push({ kind: "result", id: ev.args.taskId, at });
    else out.push({ kind: "returned", ids: [...ev.args.settledTaskIds], at });
  }
  return out;
}

const PROBE: Hex = "0x000000000000000000000000000000000000dEaD";
/** Any known task type works: the contract does not check it, only whether nodes are available. */
const PROBE_TYPE = "7de4dd42-e1e0-412e-be9c-b492e6d1d648";

/**
 * Asks the contract "would you take a new task now?" without sending anything.
 * The balance exists only inside this simulated call.
 */
export async function wouldAccept(chain: ChainInfo, block: number | "latest" = "latest"): Promise<{ accepts: boolean; reason: string }> {
  const tag = block === "latest" ? block : toHex(block);
  const feeData = encodeFunctionData({ abi: TASK_ABI, functionName: "queryLatestFeeInfo", args: [0] });
  const feeRaw = await rpc<Hex>(chain, "eth_call", [{ to: chain.tasks, data: feeData }, tag]);
  const fee = decodeFunctionResult({ abi: TASK_ABI, functionName: "queryLatestFeeInfo", data: feeRaw });
  const data = encodeFunctionData({ abi: TASK_ABI, functionName: "submitTask", args: [PROBE, PROBE_TYPE, 1n, 0, zeroAddress] });
  try {
    await rpc<Hex>(chain, "eth_call", [
      { from: PROBE, to: chain.tasks, data, value: toHex(fee.primusFee + fee.attestorFee) },
      tag,
      { [PROBE]: { balance: toHex(10n ** 18n) } },
    ]);
    return { accepts: true, reason: "" };
  } catch (e) {
    if (e instanceof RpcError && e.kind === "refused") return { accepts: false, reason: e.message.replace(/^execution reverted:?\s*/i, "") };
    throw e;
  }
}

/** The last block at or before a moment, found by halving between two known blocks. */
export async function blockAt(chain: ChainInfo, time: number, lo: number, hi: number): Promise<number> {
  let [a, b] = [lo, hi];
  let [ta, tb] = await Promise.all([blockTime(chain, a), blockTime(chain, b)]);
  if (time <= ta) return a;
  if (time >= tb) return b;
  while (b - a > 1) {
    // Guess by proportion, but always move at least a little.
    const guess = a + Math.round(((time - ta) / (tb - ta)) * (b - a));
    const m = Math.min(b - 1, Math.max(a + 1, guess));
    const tm = await blockTime(chain, m);
    if (Math.abs(tm - time) <= 5) return m;
    if (tm <= time) [a, ta] = [m, tm];
    else [b, tb] = [m, tm];
  }
  return a;
}
