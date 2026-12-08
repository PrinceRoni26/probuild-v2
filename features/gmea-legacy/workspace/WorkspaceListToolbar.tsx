import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react-gmea";
import styles from "@/features/gmea-legacy/workspace/workspace.module.css";
import WorkspaceTabSwitch, { type WorkspaceTabItem } from "@/features/gmea-legacy/workspace/WorkspaceTabSwitch";
import WorkspaceSearchInput from "@/features/gmea-legacy/workspace/WorkspaceSearchInput";

export default function WorkspaceListToolbar<T extends string>({ tabs, tab, onTabChange, query, onQueryChange, searchLabel, placeholder, children, hasFilters, onReset, tabsLabel = "Filter by status", filtersClassName = "" }: {
  tabs: readonly WorkspaceTabItem<T>[];
  tab: T; onTabChange: (value: T) => void;
  query: string; onQueryChange: (value: string) => void;
  searchLabel: string; placeholder: string; children?: ReactNode;
  hasFilters: boolean; onReset: () => void;
  tabsLabel?: string;
  filtersClassName?: string;
}) {
  return <div className={styles.toolbar}>
    <div className="px-4 pt-4">
      <WorkspaceTabSwitch label={tabsLabel} mode="filter" items={tabs} value={tab} onChange={onTabChange} />
    </div>
    <div className={`${styles.filters} ${filtersClassName}`}>
      <label className={`${styles.field} ${styles.searchField}`}>
        <span>{searchLabel}</span>
        <WorkspaceSearchInput value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={placeholder} />
      </label>
      {children}
      <button type="button" onClick={onReset} disabled={!hasFilters} className={`${styles.button} ${styles.reset}`}><RotateCcw size={14} aria-hidden="true" />Reset filters</button>
    </div>
  </div>;
}
