import Link from "next/link";
import { PageHead } from "../components/PageHead.tsx";
export default function NotFound() {
  return <PageHead title="This page does not exist"><section className="card"><p>Check the address, or go back to the <Link href="/">live status</Link>.</p></section></PageHead>;
}
