import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { PrimusProvider } from "../components/Primus.tsx";
import { Side } from "../components/Side.tsx";
import "./globals.css";

const sans = Source_Sans_3({ subsets: ["latin"], variable: "--sans", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], axes: ["opsz"], variable: "--serif", display: "swap" });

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
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <PrimusProvider>
          <div className="app">
            <Side />
            <div className="page">
              <main id="main">{children}</main>
              <footer>
                <p>TaskPulse for Primus is an unofficial community tool. It is not made or endorsed by Primus Labs. It reads Primus’s public contracts on Base and Base Sepolia, sends nothing, and stores nothing about you.</p>
                <p><a href="https://github.com/vigneshwar999/taskpulse">Source code</a> <a href="https://docs.primuslabs.xyz/">Primus docs</a></p>
              </footer>
            </div>
          </div>
        </PrimusProvider>
      </body>
    </html>
  );
}
