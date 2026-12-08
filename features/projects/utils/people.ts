import type { PersonOption } from "@/types/app";

/** A person's display name, "—" when none is set. Pure, so client lists can use it too. */
export function personName(people: PersonOption[], id: string | null | undefined) {
  if (!id) return "—";
  return people.find((person) => person.id === id)?.full_name ?? "Unknown";
}
