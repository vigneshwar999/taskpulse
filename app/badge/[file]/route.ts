import { CHAIN_KEYS, type ChainKey } from "../../../lib/chain.ts";
import { CACHE } from "../../../lib/server.ts";
import { liveStatus, type State } from "../../../lib/status.ts";
import { CHAIN_NAME, STATE_SHORT } from "../../../lib/words.ts";

export const dynamic = "force-dynamic";

const COLOR: Record<State, string> = { working: "#0a6b3d", struggling: "#6e5a00", refusing: "#a8231b", "not-finishing": "#8a4a00", quiet: "#3d4c57", unknown: "#3d4c57" };

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const key = (await params).file.replace(/\.svg$/, "") as ChainKey;
  if (!CHAIN_KEYS.includes(key)) return new Response("Use base.svg or base-sepolia.svg", { status: 404 });
  const { state } = await liveStatus(key, new URL(req.url).origin);
  const left = `Primus on ${CHAIN_NAME[key]}`;
  const right = STATE_SHORT[state];
  const a = Math.round(left.length * 6.7 + 18);
  const b = Math.round(right.length * 6.7 + 18);
  const text = (x: number, w: number, s: string) => `<text x="${x + w / 2}" y="15.5" textLength="${w - 18}" lengthAdjust="spacingAndGlyphs">${s}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${a + b}" height="22" role="img" aria-label="${left}: ${right}"><title>${left}: ${right}</title><rect width="${a + b}" height="22" rx="4" fill="#1c2226"/><path d="M${a} 0h${b - 4}a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-${b - 4}z" fill="${COLOR[state]}"/><g fill="#fff" font-family="Verdana,Geneva,sans-serif" font-size="12" text-anchor="middle">${text(0, a, left)}${text(a, b, right)}</g></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": CACHE, "Access-Control-Allow-Origin": "*" } });
}
