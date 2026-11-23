import Link from "next/link";
import { EmptyState } from "@/components/app/PageHeader";

export default function NotFound() {
  return (
    <EmptyState title="Not found">
      This page does not exist or you do not have access. <Link className="underline" href="/">Go home</Link>
    </EmptyState>
  );
}
