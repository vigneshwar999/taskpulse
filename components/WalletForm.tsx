"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { isAddress } from "../lib/words.ts";

export function WalletForm({ value = "", onGo }: { value?: string; onGo?: (a: string) => void }) {
  const router = useRouter();
  const [text, setText] = useState(value);
  const [bad, setBad] = useState(false);
  useEffect(() => setText(value), [value]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = text.trim();
    if (!isAddress(a)) return setBad(true);
    setBad(false);
    // After "#" the address stays in the browser: it is never sent to our server.
    if (onGo) onGo(a);
    else router.push(`/wallet#${a}`);
  };
  return (
    <form className="find" onSubmit={submit} noValidate>
      <label htmlFor="address">Wallet address</label>
      <div>
        <input id="address" value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} placeholder="0x…" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={bad} aria-describedby="address-help" />
        <button type="submit">Show my tasks</button>
      </div>
      <p id="address-help" className={bad ? "bad" : ""} role={bad ? "alert" : undefined}>{bad ? "That is not a wallet address. It starts with 0x and has 42 characters." : "No login and no wallet connection. Never enter a private key or seed phrase."}</p>
    </form>
  );
}
