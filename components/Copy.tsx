"use client";
import { useEffect, useState } from "react";

/** Shows code with SITE replaced by the address this page is open on. */
export function Copy({ text, site }: { text: string; site: string }) {
  const [origin, setOrigin] = useState(site);
  const [ok, setOk] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const code = text.replaceAll("SITE", origin);
  return (
    <div className="code">
      <button type="button" className="plain" onClick={() => void navigator.clipboard.writeText(code).then(() => { setOk(true); setTimeout(() => setOk(false), 2000); })}>{ok ? "Copied" : "Copy"}</button>
      <pre tabIndex={0}>{code}</pre>
    </div>
  );
}
