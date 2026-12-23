"use client";
import { useState } from "react";
export function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="code">
      <button type="button" className="plain" onClick={() => void navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 2000); })}>{ok ? "Copied" : "Copy"}</button>
      <pre tabIndex={0}>{text}</pre>
    </div>
  );
}
