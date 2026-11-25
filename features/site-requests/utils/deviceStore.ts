/** Browser only: what this phone remembers for the public site page (convenience, not security). */

/** Remembers the sender's name and phone on this device (convenience only). */
export const SENDER_KEY = "probuild.siteSender";

export function readSender(): { name: string; phone: string; projectId: string } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SENDER_KEY) ?? "{}");
    return { name: String(saved.name ?? ""), phone: String(saved.phone ?? ""), projectId: String(saved.projectId ?? "") };
  } catch {
    return { name: "", phone: "", projectId: "" };
  }
}

export function saveSender(value: { name: string; phone: string; projectId: string }) {
  try {
    window.localStorage.setItem(SENDER_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked (private mode): nothing to remember.
  }
}

export function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Request numbers sent from this phone, for the tracker's "Sent from this phone" filter. */
const MINE_KEY = "probuild.siteRequestNos";

export function readMine(): number[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(MINE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

export function addMine(requestNo: number) {
  try {
    window.localStorage.setItem(MINE_KEY, JSON.stringify([requestNo, ...readMine()].slice(0, 200)));
  } catch {
    // Storage blocked: the filter just stays empty.
  }
}

/** Remembers the chosen site for the server too, so the page opens on it without a reload. */
export function rememberProject(projectId: string) {
  try {
    document.cookie = `probuild_site_project=${encodeURIComponent(projectId)}; path=/request; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  } catch {
    // Cookies blocked: the page asks again next time.
  }
}
