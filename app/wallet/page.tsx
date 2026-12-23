import type { Metadata } from "next";
import { Wallet } from "../../components/Wallet.tsx";
export const metadata: Metadata = { title: "Your Primus tasks" };
export default function Page() { return <Wallet />; }
