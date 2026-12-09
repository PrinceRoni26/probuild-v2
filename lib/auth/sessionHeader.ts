import type { Session } from "@/lib/auth/session";

/**
 * The proxy verifies the signed-in user once per request and passes it to the page in this request header, so
 * layouts and pages do not repeat the Auth and profile lookups (D-111). The proxy deletes any copy the browser
 * sends before setting its own, and only the server reads it.
 */
export const SESSION_HEADER = "x-probuild-session";

export function encodeSessionHeader(session: Session) {
  return encodeURIComponent(JSON.stringify(session));
}

export function decodeSessionHeader(value: string | null): Session | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Session;
    return parsed?.userId && parsed.profile?.role ? parsed : null;
  } catch {
    return null;
  }
}
