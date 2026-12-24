# TaskPulse for Primus

**Is Primus working right now, which tasks finish, and what happened to yours?**

**[Open the live site](https://taskpulse-wine.vercel.app)** · No login, no wallet connection, no keys. An unofficial community tool.

![TaskPulse for Primus: is Primus working right now?](docs/images/1-cover.png)

## What it does

### 1. Tells you if Primus is working

It asks the Primus contract if it would take a task, and checks if recent ones finished. It covers Base and Base Sepolia.

![Green means working, yellow means fewer tasks finish than usual, orange means new tasks are refused](docs/images/2-status.png)

### 2. Shows which tasks finish

Finish rate, usual time, and how each task did on each of the last 10 days.

![The five tasks that finished most and the five that finished least](docs/images/3-tasks.png)

### 3. Shows what happened to your tasks

Paste an address to see what finished, which fee is waiting, and what is left.

![What the wallet page shows, with a real wallet and its address hidden](docs/images/4-wallet.png)

### 4. Helps builders warn their users

A free status feed (`/api/status`) and a badge (`/badge/base.svg`).

![The badge and the status feed](docs/images/5-builders.png)

## How it works

![Primus contracts are read by a live check in the browser and by the counting on the site](docs/images/6-how-it-works.png)

The site refreshes its own figures. When someone visits and they are more than about 10 minutes old, it reads the newest blocks and counts again. A GitHub job does the same a few times a day as a backup. Figures are used only when the number of tasks read **equals the growth of the contract's own counter**.

<details>
<summary><b>How it decides the status</b></summary>

1. **Would it take a task?** A simulated `submitTask` call. Nothing is sent or paid. If the contract refuses, the state is *Not taking tasks* and its own message is shown.
2. **Do tasks finish?** Tasks past the contract's 15-minute limit are matched to `ReportResult` events. 20 or more in a row with no result, from at least two wallets and spread over half an hour, means *Not finishing*. One recent result means *Working*. Fewer tasks than that means *too few to say*. A stop on record stays open until a task finishes, even if only one wallet is still trying.
3. **Do enough finish?** Fewer than 6 in 10, out of 50 or more tasks older than 15 minutes, means *Struggling*. The misses must come from at least five wallets, with no single wallet or task type behind more than half, over at least half an hour. If 20 or more tasks show a low rate without all of that, the state is grey, not green.
4. **If the public servers do not answer**, it says *Can't tell*. It never guesses.

A past stop is listed only if the contract really refused a test task at that moment. The first version took six quiet hours for stops; asking the contract showed all six were false, so that check is now part of the counting.
</details>

<details>
<summary><b>How the figures were checked</b></summary>

- The unfinished count was compared with the contract's own `queryBalance` for 59 wallets: 59 of 59 matched (23 December 2026).
- In a sample of 162 tasks, all 106 with a result event had the contract status SUCCESS.
- Recovery was tested by replaying real blocks from 21 December through the site: it reads *Working* at 12:00 UTC and *Struggling* at 22:00.
- `pnpm test` checks the rules, and the data files shipped with the site.
</details>

<details>
<summary><b>Why it was built</b></summary>

On 22 December 2026 at 12:36:48 UTC the Primus contract on Base began refusing new tasks ("not enough nodes for select"). On Base Sepolia it kept taking tasks and fees, but no task finished after 12:53:36 UTC. We looked for a notice on the Primus points site, docs and web search and found none; X and Discord were not checked. A member or builder could not tell a network stop from their own mistake.

It matters in a normal week too: in the 7 days before the stop, 10,993 tasks were sent from 646 wallets and 80% finished. By task, the rate ran from 94% down to 14%.
</details>

## What is where

| Folder or file | What is inside |
|---|---|
| `app/` | The pages (Status, Wallet, History, Builders), the feed and the badge |
| `components/` | The parts the pages are made of |
| `lib/chain.ts` | Reads the Primus contracts |
| `lib/status.ts` | Decides the live status |
| `lib/model.ts` | The counting rules and the file format |
| `lib/advance.ts`, `lib/fresh.ts` | Bring the figures up to date |
| `scripts/collect.ts` | The same counting, run by the GitHub job |
| `test/` | Tests for the rules, the data and the refresh |
| `docs/images/` | The pictures on this page |

## Run it

Needs Node 22.18 or newer, and pnpm.

```bash
pnpm install
pnpm dev                       # http://localhost:3200
pnpm test && pnpm typecheck
```

No keys are needed. `pnpm collect public/data` refreshes the copy of the figures that ships with the site.

## Limits

- It can't say why one task failed: the network and the member can both cause it, and the chain does not say which.
- It shows whether the task contract works, not whether a proof is correct. It does not create Primus proofs.
- Records start on 25 November 2026, as far back as free public servers reach.
- It covers Base and Base Sepolia, not Primus's enterprise service or other chains.

<details>
<summary><b>More limits</b></summary>

- *Struggling* was set from one real event: from 16:00 UTC on 21 December to about 10:00 the next day, 55% of tasks on Base finished, against 83% before it. Replayed over that event, the warning shows for 71% of the time and starts about 2 h 25 min in, because the check looks back almost 3 hours. For the rest it was mostly green, including about two hours in the middle when the rate sat right at 6 in 10. In the 25 days before, it showed for 0.3% of the time, never longer than 50 minutes. Base Sepolia normally has too few tasks for it.
- *Struggling* periods are not on the History page, which lists only full stops.
- After a quiet time, the first visitor sees the older figures for a few seconds while new ones are made. The page always shows how old they are.
- The site continues from the last files GitHub published. If GitHub stops publishing for weeks, catching up takes too long and the figures grow old. The live status does not depend on this.
- Task names were read from the public points site on 23 December 2026. New types show as "Unnamed task".
</details>

## Privacy

The address you enter stays after the `#` in the link, so it is not sent to this site's server. Your browser asks a public blockchain server (PublicNode) about it and downloads one data file shared by about 1 in 256 wallets, plus the newest tasks of all wallets. The records are already public on the blockchain.

---

MIT licensed. Not made or endorsed by Primus Labs. Contract addresses and formats come from the public [Primus SDK](https://github.com/primus-labs).
