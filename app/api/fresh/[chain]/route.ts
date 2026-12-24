import { CHAIN_KEYS } from "../../../../lib/chain.ts";
import { answer } from "../../../../lib/fresh.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The task figures, brought up to date from the chain. Same format as summary.json. */
export async function GET(_: Request, { params }: { params: Promise<{ chain: string }> }) {
  return answer((await params).chain, CHAIN_KEYS, (h) => h.summary);
}
