"use client";

import type { ReactNode } from "react";

interface DashboardPageHeroProps {
  eyebrow: string;
  title: string;
  description?: string;
  isUploadAttendance?: boolean;
  actions?: ReactNode;
}

export default function DashboardPageHero({
  title,
  description,
  actions,
}: DashboardPageHeroProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-2xl font-semibold text-foreground">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
