import { deletePushSubscriptionAction, savePushSubscriptionAction } from "@/actions/notifications";

/** Browser only: phone/desktop pop-ups when the app is closed (free Web Push). */

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
    && Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
}

/** iPhone/iPad only allow push when the site is opened from the Home Screen. */
export function needsHomeScreen() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function currentPushEndpoint(): Promise<string | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub?.endpoint ?? null;
}

/** Asks permission, subscribes this browser and saves it. Returns an error message or null. */
export async function enablePush(phone?: string): Promise<string | null> {
  if (!pushSupported()) return "This browser can't show phone alerts.";
  if (needsHomeScreen()) return "On iPhone, first tap Share, then Add to Home Screen, then open ProBuild from there.";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Alerts are blocked. Allow notifications for this site in your browser settings.";
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }));
  const json = sub.toJSON();
  const result = await savePushSubscriptionAction({
    endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "", phone,
  });
  return result.ok ? null : result.error;
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await deletePushSubscriptionAction({ endpoint: sub.endpoint });
  await sub.unsubscribe();
}
