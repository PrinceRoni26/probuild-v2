import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
export type SiteRequestRow = Tables["site_requests"]["Row"];
export type SiteRequestLineRow = Tables["site_request_lines"]["Row"];
export type SiteRequestPhotoRow = Tables["site_request_photos"]["Row"];

export type SiteRequestWithLines = SiteRequestRow & {
  lines: SiteRequestLineRow[];
  photos: Pick<SiteRequestPhotoRow, "id" | "file_name">[];
};

export type PublicProject = { id: string; name: string };
