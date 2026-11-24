"use client";

import { ImageIcon } from "lucide-react";
import { getRequestPhotoUrlsAction } from "@/actions/siteRequests";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/components/app/useRunAction";

/** Opens the site photos attached to a request (signed links, after an RLS check). */
export function RequestPhotosButton({ requestId, count }: { requestId: string; count: number }) {
  const { pending, run } = useRunAction();
  if (count <= 0) return null;
  return (
    <Button size="sm" variant="outline" loading={pending}
      onClick={() => run(() => getRequestPhotoUrlsAction({ requestId }), {
        onSuccess: (photos) => photos.forEach((photo) => window.open(photo.url, "_blank", "noopener")),
      })}>
      {pending ? null : <ImageIcon aria-hidden />} {count === 1 ? "View photo" : `View ${count} photos`}
    </Button>
  );
}
