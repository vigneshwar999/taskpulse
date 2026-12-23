# TaskPulse for Primus

**Is Primus working right now, which tasks finish, and what happened to yours?**

**Live: [taskpulse-wine.vercel.app](https://taskpulse-wine.vercel.app)**

An unofficial community tool for people who use [Primus](https://primuslabs.xyz/) zkTLS tasks, and for people who build on them. No login, no wallet connection, no keys.

![TaskPulse status page](docs/home.png)

## What it does

| | |
|---|---|
| **Live status** | Asks Primus's task contract, from your browser, whether it would take a new task, then checks whether recent tasks are finishing. Base and Base Sepolia. |
| **Which tasks finish** | Finish rate and usual time for each points task, over 7 days or 24 hours, and how each of the last 10 days went. |
| **Your tasks** | Paste an address: what finished, what did not, which fee is waiting, and which tasks are left. Save a picture to share: it carries counts only, with no address and no app names. |
| **History** | Both networks right now, and every stop found since records begin, with its start time. |
| **For builders** | A status feed (`/api/status`) and a badge (`/badge/base.svg`), so an app can warn its users before they pay a fee. |

## Why

On 22 December 2026 at 12:36:48 UTC the Primus contract on Base began refusing new tasks ("not enough nodes for select"). On Base Sepolia it kept taking tasks and fees, but no task finished after 12:53:36 UTC. We looked for a notice on the Primus points site, docs and web search and found none; X and Discord were not checked. A member or builder could not tell a network stop from their own mistake.

It matters in a normal week too: in the 7 days before the stop, 10,993 tasks were sent from 646 wallets and 80% finished. By task, the rate ran from 94% down to 14%.

## How it decides

1. **Would it take a task?** A simulated `submitTask` call. Nothing is sent or paid. If the contract refuses, the state is *Not taking tasks* and its own message is shown.
2. **Do tasks finish?** Tasks past the contract's 15-minute limit are matched to `ReportResult` events. 20 or more in a row with no result, from at least two wallets and spread over half an hour, means *Not finishing*. (One script sending a quick burst once looked like a stop; it no longer does.) One recent result means *Working*. Fewer tasks than that means *too few to say*. A stop already in the records stays open until a task finishes, even if only one wallet is still trying; blocks newer than the records are read to be sure, up to about a day.
3. **Do enough finish?** Fewer than 6 in 10, out of 50 or more tasks older than 15 minutes, means *Struggling*. The misses must come from at least five wallets, with no single wallet or task type behind more than half, over at least half an hour. If 20 or more tasks show a low rate without all of that, the state is grey, not green.
4. **If the public servers do not answer**, it says *Can't tell*. It never guesses.

A past stop is listed only if the contract really refused a test task at that moment. The first version flagged six quiet hours as stops; asking the contract showed all six were false, so that check is now part of the collector.

## Are the figures right?

- Data is published only when the number of tasks read **equals the growth of the contract's own counter**. Otherwise nothing is written.
- The unfinished count was compared with the contract's own `queryBalance` for 59 wallets: 59 of 59 matched (23 December 2026).
- In a sample of 162 tasks, all 106 with a result event had the contract status SUCCESS.
- Recovery was tested by replaying real blocks from 21 December through the site: it reads "Primus is working on Base".
- `pnpm test` checks the rules, and the data files shipped with the site.

## Limits

- A task can fail because of the network **or** the member: a closed tab, or a condition not met. The chain does not say which. A low rate does not mean a task is broken.
- *Struggling* was set from one real event: from 16:00 UTC on 21 December to about 10:00 the next day, 55% of tasks on Base finished, against 83% before it. Replayed over that event, the warning shows for 71% of the time and starts about 2 h 25 min in, because the check looks back almost 3 hours. For the rest it was mostly green, including about two hours in the middle when the rate sat right at 6 in 10. In the 25 days before, it showed for 0.3% of the time, never longer than 50 minutes. Base Sepolia normally has too few tasks for it.
- *Struggling* periods are not in the status history, which lists only full stops.
- Records start on 25 November 2026, as far back as free public servers reach. "Finished, at any date" on the wallet page is read from the contract and has no such limit.
- It shows whether the task contract works, not whether a proof is correct. It does not create Primus proofs.
- It does not cover Primus's enterprise service or other chains.
- Task names were read from the public points site on 23 December 2026. New types show as "Unnamed task".
- Reasons for a stop are not known from the chain. Ask Primus.

## Privacy

The address you enter stays after the `#` in the link, so it is not sent to this site's server. Your browser asks a public blockchain server (PublicNode) about it and downloads one data file shared by about 1 in 256 wallets. The records are already public on the blockchain.

## Run it

Needs Node 22.18 or newer, and pnpm.

```bash
pnpm install
pnpm dev                       # http://localhost:3200
pnpm test && pnpm typecheck
pnpm collect public/data       # refresh the bundled data, about a minute
```

`.github/workflows/data.yml` runs the collector on a schedule (twice an hour is requested; GitHub may run it less often) and publishes to the `data` branch as a single commit. The site uses that branch when it is newer than the bundled copy. No secrets are needed.

```
lib/chain.ts     contract calls and events
lib/model.ts     counting rules, stops, data files
lib/status.ts    the live decision
lib/daily.ts     the daily chart
scripts/         collector
components/ app/ website, feed, badge
```

MIT licensed. Not made or endorsed by Primus Labs. Contract addresses and formats come from the public [Primus SDK](https://github.com/primus-labs).
