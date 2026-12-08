import type { ReactNode } from "react";

// Old ProBuild look for GMEA pages, for the GMEA account and the CEO alike (D-043).
export default function Layout({ children }: { children: ReactNode }) {
  return <div className="gmea-legacy gmea-page">{children}</div>;
}
