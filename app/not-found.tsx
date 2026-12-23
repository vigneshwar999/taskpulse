import Link from "next/link";
import { Band } from "../components/Band.tsx";
export default function NotFound() {
  return <><Band title="This page does not exist"><p>Check the address, or go back to the <Link href="/">live status</Link>.</p></Band><div className="block" /></>;
}
