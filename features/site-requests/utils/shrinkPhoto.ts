/**
 * Browser only. Downscales a phone photo to at most 1600px on the long side as
 * JPEG, so site uploads stay small on mobile data. Falls back to the original.
 */
export async function shrinkPhoto(file: File, maxSide = 1600, quality = 0.8): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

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
