"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createCurtain, leftPath } from "@/features/takeoff/utils/curtain";

const EXIT_MESSAGE = "probuild-takeoff-exit";
const CAPTION = "ProPlan · Beta";
const EXIT_CAPTION = "Back to ProBuild";

// Inline styles, not Tailwind classes: the layer must cover the sidebar (z-40) even while the dev
// server is still rebuilding the style sheet. Without them the iframe falls back to 300×150 px.
const FRAME: CSSProperties = { display: "block", width: "100%", height: "100%", border: 0 };
const noSubscribe = () => () => {};

/**
 * ProPlan fills the whole window, over the sidebar (D-153), and opens and closes like a film cut:
 * fade to black, a short title, fade up on the tool; on exit, fade to black, go back, fade up on the
 * page. Esc inside the tool first cancels a drawing or selection; the next Esc (or Exit) leaves.
 */
export function TakeoffFullscreen() {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  // Rendered into <body> so no parent in the app layout can clip it or stack above it.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [ready, setReady] = useState(false);
  const didLoad = useRef(false);
  const onLoaded = useRef<(() => void) | null>(null);
  const leaving = useRef(false);

  // Entrance: black in, hold on the title while the tool loads, then fade up on it.
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    const curtain = createCurtain(CAPTION);
    (async () => {
      await curtain.close(380);
      if (cancelled) return curtain.open(0);
      setReady(true);
      // The iframe loads behind the black from the start; wait for it, but never longer than 2.5 s.
      await new Promise<void>((resolve) => {
        if (didLoad.current) return resolve();
        onLoaded.current = resolve;
        window.setTimeout(resolve, 2500);
      });
      await new Promise((r) => setTimeout(r, 350));
      await curtain.open(700);
      frame.current?.focus();
    })();
    return () => {
      cancelled = true;
    };
  }, [mounted]);

  // Exit: black in, go back, then fade up on the page underneath.
  const exit = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    const curtain = createCurtain(EXIT_CAPTION);
    await curtain.close(420);
    await new Promise((r) => setTimeout(r, 250));
    const from = window.location.pathname;
    if (window.history.length > 1) router.back();
    else router.push("/projects");
    await leftPath(from);
    await curtain.open(650);
  }, [router]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === EXIT_MESSAGE) void exit();
    };
    // Esc while focus is outside the tool (before the first click in it).
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") void exit();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onKey);
    };
  }, [exit]);

  if (!mounted) return null;
  // Until the screen is black, keep the layer invisible so the cut hides the swap.
  const layer: CSSProperties = { position: "fixed", inset: 0, zIndex: 1000, background: "#ffffff", visibility: ready ? "visible" : "hidden" };
  return createPortal(
    <div style={layer}>
      <iframe
        ref={frame}
        src="/demo/takeoff/index.html?app=1"
        title="ProPlan"
        onLoad={() => {
          didLoad.current = true;
          onLoaded.current?.();
        }}
        style={FRAME}
      />
    </div>,
    document.body,
  );
}
