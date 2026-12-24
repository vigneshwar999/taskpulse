import { CHAIN_KEYS } from "../../../../../lib/chain.ts";
import { answer, changes } from "../../../../../lib/fresh.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tasks of all wallets since the published files. The wallet page picks its own, so no address is sent here. */
export async function GET(_: Request, { params }: { params: Promise<{ chain: string }> }) {
  return answer((await params).chain, CHAIN_KEYS, changes);
}
