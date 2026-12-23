"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ChainKey } from "../lib/chain.ts";
import { useLive } from "../lib/useLive.ts";
import { CHAIN_NAME, STATE_TITLE } from "../lib/words.ts";

const ONLY_BASE: ChainKey[] = ["base"];

/** The top of every inner page: the same colour signal as the home page. */
export function Band({ title, children }: { title: string; children: ReactNode }) {
  const s = useLive(ONLY_BASE).base;
  return (
    <section className={`signal inner ${s ? s.state : "checking"}`}>
      <div className="wrap">
        <p className="now" role="status">
          <b>{s ? `${STATE_TITLE[s.state]}${s.state === "unknown" ? "" : ` on ${CHAIN_NAME.base}`}` : "Checking Primus…"}</b> <Link href="/">See live status</Link>
        </p>
        <div className="split"><h1>{title}</h1>{children}</div>
      </div>
    </section>
  );
}
