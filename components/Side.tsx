"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clock } from "../lib/words.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { usePrimus } from "./Primus.tsx";

const PAGES: [string, string, IconName][] = [["/", "Status", "pulse"], ["/wallet", "Wallet", "wallet"], ["/history", "History", "history"], ["/builders", "Builders", "code"]];

export function Side() {
  const path = usePathname();
  const base = usePrimus().live.base;
  return (
    <header className="side">
      <Link href="/" className="brand"><Icon name="pulse" />TaskPulse</Link>
      <nav aria-label="Main">
        {PAGES.map(([href, label, icon]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><i><Icon name={icon} /></i>{label}</Link>
        ))}
      </nav>
      <p className="checked">{base ? `Checked from your browser at ${clock(base.checkedAt)} UTC. Checks again every minute.` : "Checking Primus from your browser…"}</p>
    </header>
  );
}
