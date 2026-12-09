import type { ReactNode } from "react";

export interface WorkspaceMetric {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}

export default function WorkspaceSummaryCards({ cards, ariaLabel, className = "xl:grid-cols-4" }: {
  cards: WorkspaceMetric[];
  ariaLabel: string;
  className?: string;
}) {
  // Phones: two per row, smaller numbers, no hint line (D-114).
  return <section aria-label={ariaLabel} className={`grid grid-cols-2 gap-3 sm:gap-4 ${className}`}>
    {cards.map(card => <article key={card.label} className="workspace-surface min-w-0 px-3 py-3 sm:px-5 sm:py-5">
      <p className="text-[13px] font-medium leading-5 text-[#365b56] sm:text-[15px]">{card.label}</p>
      <p className="mt-1.5 wrap-break-word text-lg font-semibold leading-tight tracking-[-.035em] text-[#1d1d1f] tabular-nums sm:mt-3 sm:text-[30px]">{card.value}</p>
      {card.hint && <p className="mt-2 hidden text-[13px] leading-5 text-[#53736f] sm:block">{card.hint}</p>}
    </article>)}
  </section>;
}
