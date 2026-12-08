import type { ReactNode } from "react";

/** Page title in the same style as every other ProBuild page (PageHeader, D-086). `eyebrow` is kept for callers but not shown. */
export default function WorkspacePageHeader({ title, description, actions }: {
  eyebrow?: string; title: string; description: string; actions?: ReactNode;
}) {
  return <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
    <div className="min-w-0">
      <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}
