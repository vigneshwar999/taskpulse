import { CHAIN_KEYS, type ChainKey } from "../../../lib/chain.ts";
import { CACHE } from "../../../lib/server.ts";
import { STATE_COLOR } from "../../../lib/colors.ts";
import { liveStatus } from "../../../lib/status.ts";
import { CHAIN_NAME, STATE_SHORT } from "../../../lib/words.ts";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const key = (await params).file.replace(/\.svg$/, "") as ChainKey;
  if (!CHAIN_KEYS.includes(key)) return new Response("Use base.svg or base-sepolia.svg", { status: 404 });
  const { state } = await liveStatus(key, new URL(req.url).origin);
  const left = `Primus on ${CHAIN_NAME[key]}`;
  const right = STATE_SHORT[state];
  const a = Math.round(left.length * 6.7 + 18);
  const b = Math.round(right.length * 6.7 + 18);
  const text = (x: number, w: number, s: string, ink: string) => `<text fill="${ink}" x="${x + w / 2}" y="15.5" textLength="${w - 18}" lengthAdjust="spacingAndGlyphs">${s}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${a + b}" height="22" role="img" aria-label="${left}: ${right}"><title>${left}: ${right}</title><rect width="${a + b}" height="22" rx="4" fill="#1c1916"/><path d="M${a} 0h${b - 4}a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-${b - 4}z" fill="${STATE_COLOR[state].back}"/><g font-family="Verdana,Geneva,sans-serif" font-size="12" text-anchor="middle">${text(0, a, left, "#fff")}${text(a, b, right, STATE_COLOR[state].ink)}</g></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": CACHE, "Access-Control-Allow-Origin": "*" } });
}
