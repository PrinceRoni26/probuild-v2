import { toast } from "sonner";

export type FeedItem = { id: string; title: string; body: string | null; tone: string; href: string | null; createdAt: string; unread: boolean };

export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** Facebook-style pop-up for one new item. */
export function showToast(item: { title: string; body: string | null; tone: string; href: string | null }, open: (href: string) => void) {
  const options = {
    description: item.body ?? undefined,
    duration: 6000,
    action: item.href ? { label: "Open", onClick: () => open(item.href!) } : undefined,
  };
  if (item.tone === "success") toast.success(item.title, options);
  else if (item.tone === "danger") toast.error(item.title, options);
  else if (item.tone === "warning") toast.warning(item.title, options);
  else toast.info(item.title, options);
}
