import type { Metadata } from "next";
import { History } from "../../components/History.tsx";
export const metadata: Metadata = { title: "Status history", description: "Every time Primus stopped taking or finishing tasks, with the start time and length." };
export default function Page() { return <History />; }
