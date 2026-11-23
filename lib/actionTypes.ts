/** Result of every server action. Safe to import from client components. */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
