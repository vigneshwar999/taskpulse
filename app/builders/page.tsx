import type { Metadata } from "next";
import { PageHead } from "../../components/PageHead.tsx";
import { Copy } from "../../components/Copy.tsx";
import { CHAINS, CHAIN_KEYS } from "../../lib/chain.ts";
import { DATA_URL } from "../../lib/data.ts";

export const metadata: Metadata = { title: "For builders", description: "A free status feed and badge for apps built on Primus." };

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3200";

const STATES: [string, string][] = [
  ["working", "New tasks are accepted and recent ones finish."],
  ["struggling", "Tasks are accepted, but fewer than 6 in 10 finished, out of 50 or more, across many wallets and task types."],
  ["refusing", "The contract turns new tasks away. Its own message is in “reason”."],
  ["not-finishing", "Tasks are accepted and charged, but the last 20 or more, from at least two wallets over half an hour, got no result. It stays this way until a task finishes."],
  ["quiet", "Tasks are accepted, but there is too little to say if they finish."],
  ["unknown", "The blockchain servers did not answer. This says nothing about Primus."],
];

export default function Builders() {
  return (
    <PageHead title="Tell your users when it’s not your fault">
      <p className="lead">If your app uses Primus, a stop on the network looks like a bug in your app. Check first, and say so. The badge and the feed are free, need no key, and refresh every minute.</p>
      <section className="card prose">
      <h2>Badge</h2>
      <p className="badges">{CHAIN_KEYS.map((k) => <img key={k} src={`/badge/${k}.svg`} alt={`Primus status on ${CHAINS[k].name}`} height={22} />)}</p>
      <Copy site={site} text={`[![Primus on Base Sepolia](SITE/badge/base-sepolia.svg)](SITE)`} />

      </section>
      <section className="card prose">
      <h2>Status feed</h2>
      <Copy site={site} text={`const res = await fetch("SITE/api/status");
const status = await res.json();

if (status["base-sepolia"].state !== "working") {
  // Warn before the user pays a task fee.
  console.log(status["base-sepolia"].label, status["base-sepolia"].since);
}`} />
      <table className="board"><thead><tr><th>state</th><th>What it means</th></tr></thead><tbody>{STATES.map(([a, b]) => <tr key={a}><td><code>{a}</code></td><td>{b}</td></tr>)}</tbody></table>

      </section>
      <section className="card prose">
      <h2>How the check works</h2>
      <ol>
        <li>We simulate sending one task to the Primus contract. Nothing is sent and nothing is paid. The contract says whether it would accept it.</li>
        <li>We read the latest tasks and count which ones have a result. A task has 15 minutes, the contract’s own limit, before it counts as unfinished.</li>
        <li>Task figures come from public records, and are published only when our total equals the contract’s own counter.</li>
      </ol>
      <p>Contracts: {CHAIN_KEYS.map((k, i) => <span key={k}>{i > 0 && ", "}<a href={`${CHAINS[k].explorer}/address/${CHAINS[k].tasks}`}>{CHAINS[k].name}</a></span>)}. Raw figures: <a href={`${DATA_URL}/base/summary.json`}>summary.json</a>. The file says when it was last refreshed.</p>

      <h2>Limits</h2>
      <ul>
        <li>This shows whether Primus’s task contract works, not whether a proof is correct.</li>
        <li>It covers the public network on Base and Base Sepolia, not Primus’s separate enterprise service or other chains.</li>
        <li>Task names were read from the Primus points site on 23 December 2026. New types show as unnamed until added.</li>
      </ul>
      </section>
    </PageHead>
  );
}
