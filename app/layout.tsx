import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font", display: "swap" });

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3200";
const description = "See whether Primus is working right now, which tasks finish, and what happened to yours. No login, no wallet connection.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "TaskPulse for Primus: is Primus working right now?", template: "%s | TaskPulse for Primus" },
  description,
  openGraph: { title: "TaskPulse for Primus: is Primus working right now?", description, type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top wrap">
          <Link href="/" className="brand">
            <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true"><path d="M1 13h6l3-11 5 16 4-9 2 4h6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" /></svg>
            TaskPulse
          </Link>
          <nav aria-label="Main">
            <Link href="/#tasks">Tasks</Link>
            <Link href="/wallet">Wallet</Link>
            <Link href="/builders">Builders</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <p>TaskPulse for Primus is an unofficial community tool. It is not made or endorsed by Primus Labs. It reads Primus’s public contracts on Base and Base Sepolia, sends nothing, and stores nothing about you.</p>
            <p><a href="https://github.com/vigneshwar999/taskpulse">Source code</a> <a href="https://docs.primuslabs.xyz/">Primus docs</a></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
