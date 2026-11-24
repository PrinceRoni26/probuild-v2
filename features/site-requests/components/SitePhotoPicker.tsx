"use client";

import { useEffect, useMemo } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shrinkPhoto } from "@/features/site-requests/utils/shrinkPhoto";

export const MAX_SITE_PHOTOS = 3;

export function SitePhotoPicker({ photos, onChange, onError }: { photos: File[]; onChange: (photos: File[]) => void; onError: (message: string) => void }) {
  const previews = useMemo(() => photos.map((file) => URL.createObjectURL(file)), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (photos.length + files.length > MAX_SITE_PHOTOS) onError(`You can attach up to ${MAX_SITE_PHOTOS} photos.`);
    const room = files.slice(0, MAX_SITE_PHOTOS - photos.length).filter((file) => file.type.startsWith("image/"));
    const small = await Promise.all(room.map((file) => shrinkPhoto(file)));
    const tooBig = small.filter((file) => file.size > 5 * 1024 * 1024);
    if (tooBig.length) onError("A photo is still larger than 5 MB. Try another one.");
    onChange([...photos, ...small.filter((file) => file.size <= 5 * 1024 * 1024)]);
  }

  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">Photos <span className="font-normal text-muted-foreground">(optional, up to {MAX_SITE_PHOTOS})</span></span>
      {photos.length ? (
        <ul className="flex flex-wrap gap-2">
          {photos.map((file, index) => (
            <li key={`${file.name}-${index}`} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
              <img src={previews[index]} alt={`Photo ${index + 1}`} className="size-20 rounded-lg border object-cover" />
              <Button type="button" size="icon-xs" variant="secondary" className="absolute -top-2 -right-2 rounded-full shadow"
                aria-label={`Remove photo ${index + 1}`} onClick={() => onChange(photos.filter((_, i) => i !== index))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < MAX_SITE_PHOTOS ? (
        <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input text-sm font-medium hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
          <Camera aria-hidden className="size-4" /> Take or add a photo
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={pick} />
        </label>
      ) : null}
    </div>
  );
}
