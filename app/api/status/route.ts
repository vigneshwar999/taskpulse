import { CHAIN_KEYS } from "../../../lib/chain.ts";
import { CACHE, report } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const reports = await Promise.all(CHAIN_KEYS.map(async (k) => [k, await report(k, origin)] as const));
  return Response.json(Object.fromEntries(reports), { headers: { "Cache-Control": CACHE, "Access-Control-Allow-Origin": "*" } });
}
