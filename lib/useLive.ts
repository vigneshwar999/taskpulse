"use client";
import { useEffect, useState } from "react";
import { CHAIN_KEYS, type ChainKey } from "./chain.ts";
import { liveStatus, type LiveStatus } from "./status.ts";

export type Live = Partial<Record<ChainKey, LiveStatus>>;

/** Checks the chain now, then every minute while the page is visible. */
export function useLive(keys: ChainKey[] = CHAIN_KEYS): Live {
  const [live, setLive] = useState<Live>({});
  const list = keys.join();
  useEffect(() => {
    let on = true;
    const check = () => {
      if (document.hidden) return;
      for (const k of list.split(",") as ChainKey[]) void liveStatus(k).then((s) => on && setLive((p) => ({ ...p, [k]: s })));
    };
    check();
    const id = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      on = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [list]);
  return live;
}
