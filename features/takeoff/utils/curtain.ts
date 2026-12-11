/**
 * Movie-style black curtain for ProPlan (D-153): fade to black, hold, fade back in.
 * A plain DOM node on <body>, outside React, so it stays up while the route changes
 * underneath it and can fade out after the next page has rendered.
 */

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export type Curtain = { close: (ms: number) => Promise<void>; open: (ms: number) => Promise<void> };

/** Adds a transparent black layer; `close` fades it to black, `open` fades it away and removes it. */
export function createCurtain(caption?: string): Curtain {
  const still = reducedMotion();
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed", inset: "0", zIndex: "2000", background: "#000", opacity: "0",
    display: "grid", placeItems: "center", pointerEvents: "none",
  });
  if (caption) {
    const text = document.createElement("div");
    text.textContent = caption;
    Object.assign(text.style, {
      color: "rgba(255,255,255,.88)", font: "600 15px var(--font-montserrat), Montserrat, sans-serif",
      letterSpacing: "0.32em", textTransform: "uppercase", opacity: "0", transform: "translateY(6px)",
      transition: still ? "none" : "opacity 500ms ease 150ms, transform 700ms cubic-bezier(.2,.8,.2,1) 150ms",
    });
    el.appendChild(text);
  }
  document.body.appendChild(el);
  const fade = async (to: number, ms: number) => {
    const d = still ? 0 : ms;
    el.style.transition = `opacity ${d}ms cubic-bezier(.4,0,.2,1)`;
    void el.offsetWidth; // start from the current opacity
    el.style.opacity = String(to);
    const text = el.firstElementChild as HTMLElement | null;
    if (text) {
      text.style.opacity = to ? "1" : "0";
      text.style.transform = to ? "translateY(0)" : "translateY(-4px)";
    }
    await wait(d);
  };
  return {
    close: (ms) => fade(1, ms),
    open: async (ms) => {
      await fade(0, ms);
      el.remove();
    },
  };
}

/** Resolves once the address bar has left `pathname` (or after `timeout`), plus a beat for the page to paint. */
export async function leftPath(pathname: string, timeout = 3000) {
  const start = Date.now();
  while (window.location.pathname === pathname && Date.now() - start < timeout) await wait(50);
  await wait(180);
}
