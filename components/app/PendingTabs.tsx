"use client";

import { createContext, useContext, useEffect, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Tabs that are links (`?tab=…`) re-render the page on the server. Without this, a click
 * shows nothing until the server answers. Here the clicked tab lights up at once and
 * `TabPanel` shows a skeleton until the new content arrives.
 *
 *   <PendingTabsProvider>
 *     <TabLink href="?tab=a" active …>A</TabLink>
 *     <TabPanel fallback={<Skeleton />}>{content}</TabPanel>
 *   </PendingTabsProvider>
 */
type PendingTabs = { pendingHref: string | null; navigate: (href: string) => void };

const PendingTabsContext = createContext<PendingTabs | null>(null);

export function PendingTabsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);

  function navigate(href: string) {
    setTarget(href);
    startTransition(() => router.push(href, { scroll: false }));
  }

  return (
    <PendingTabsContext.Provider value={{ pendingHref: isPending ? target : null, navigate }}>
      {children}
    </PendingTabsContext.Provider>
  );
}

function isPlainClick(event: MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** A tab link. Class names are strings so server components can render it. */
export function TabLink({
  href, active, className, activeClassName, inactiveClassName, children, dataTour,
}: {
  /** Target for the tutorial's guided tour (D-139). */
  dataTour?: string;
  href: string;
  active: boolean;
  className?: string;
  activeClassName: string;
  inactiveClassName: string;
  children: ReactNode;
}) {
  const tabs = useContext(PendingTabsContext);
  const pendingHref = tabs?.pendingHref ?? null;
  const shownActive = pendingHref ? pendingHref === href : active;
  const [intent, setIntent] = useState(false);
  return (
    <Link
      data-tour={dataTour}
      href={href}
      scroll={false}
      // Load the whole tab in the background once the pointer or keyboard reaches it, so the
      // click usually finds it ready (D-051).
      prefetch={intent ? true : null}
      onPointerEnter={() => setIntent(true)}
      onFocus={() => setIntent(true)}
      aria-current={shownActive ? "page" : undefined}
      onClick={(event) => {
        if (!tabs || active || !isPlainClick(event)) return;
        event.preventDefault();
        tabs.navigate(href);
      }}
      className={cn(className, shownActive ? activeClassName : inactiveClassName)}
    >
      {children}
    </Link>
  );
}

/** How long a first visit may take before the skeleton appears (quick answers never flash it). */
const SKELETON_DELAY_MS = 250;
/** Tabs remembered per page; the oldest is dropped past this. */
const MAX_REMEMBERED = 12;

/**
 * The content area of a tabbed page (D-051).
 * - A tab opened before shows its last content at once while fresh data loads in the
 *   background, then updates in place (no skeleton).
 * - A tab never opened shows `fallback` only if loading takes longer than 250 ms.
 * `currentHref` must match the TabLink href of the tab being shown.
 */
export function TabPanel({ currentHref, fallback, fallbacks, children }: {
  currentHref: string;
  fallback: ReactNode;
  /** A skeleton per tab href, when tabs look different (falls back to `fallback`). */
  fallbacks?: Record<string, ReactNode>;
  children: ReactNode;
}) {
  const tabs = useContext(PendingTabsContext);
  const pendingHref = tabs?.pendingHref ?? null;
  const [remembered, setRemembered] = useState<ReadonlyMap<string, ReactNode>>(() => new Map([[currentHref, children]]));
  const [slowHref, setSlowHref] = useState<string | null>(null);

  // Remember the latest content of the tab on screen (updates after every refresh too).
  // Adjusting state during render is React's pattern for values derived from props.
  if (remembered.get(currentHref) !== children) {
    const next = new Map(remembered);
    next.delete(currentHref);
    next.set(currentHref, children);
    while (next.size > MAX_REMEMBERED) next.delete(next.keys().next().value as string);
    setRemembered(next);
  }

  useEffect(() => {
    if (!pendingHref) return;
    const timer = setTimeout(() => setSlowHref(pendingHref), SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pendingHref]);

  // One wrapper in every state (display: contents keeps the page grid and gaps as they are).
  let shown = children;
  let busy = false;
  if (pendingHref && pendingHref !== currentHref) {
    const earlier = remembered.get(pendingHref);
    if (earlier !== undefined) {
      shown = earlier;
      busy = true;
    } else if (slowHref === pendingHref) {
      shown = fallbacks?.[pendingHref] ?? fallback;
      busy = true;
    }
  }
  return <div className="contents" aria-busy={busy || undefined}>{shown}</div>;
}

/** For a picker (select) that changes the URL: same loading behaviour as a TabLink. */
export function usePendingNavigate() {
  const tabs = useContext(PendingTabsContext);
  const router = useRouter();
  return tabs?.navigate ?? ((href: string) => router.push(href, { scroll: false }));
}
