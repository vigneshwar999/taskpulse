"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { STATE_SHORT } from "../lib/words.ts";
import { Icon, STATE_ICON } from "./Icon.tsx";
import { usePrimus } from "./Primus.tsx";

/** The top of every page but Status: the live state in one line, then the title. */
export function PageHead({ title, status = true, children }: { title: string; status?: boolean; children?: ReactNode }) {
  const s = usePrimus().live.base;
  return (
    <>
      {status && <p className={`line ${s?.state ?? "checking"}`} role="status">
        <span><Icon name={s ? STATE_ICON[s.state] : "ask"} /> Primus on Base: <b>{s ? STATE_SHORT[s.state] : "Checking…"}</b></span>
        <Link href="/">See live status</Link>
      </p>}
      <h1 className="title">{title}</h1>
      {children}
    </>
  );
}
