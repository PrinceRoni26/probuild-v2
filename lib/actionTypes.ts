/** Result of every server action. Safe to import from client components. */
/** `fieldErrors`: message per input name, so the form can mark those fields red (D-050). */
export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };
