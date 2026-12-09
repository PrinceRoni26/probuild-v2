"use client";

import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A numbered list (1., 2., 3. …) edited one item per box (D-060). Stored as text with one item
 * per line, so the PDF numbers them the same way. Enter adds the next item; Backspace in an
 * empty box removes it.
 */
export function NumberedListField({
  label, value, onChange, placeholder, addLabel, hideLabel,
}: {
  label: string;
  /** The heading is shown elsewhere (e.g. on a fold). */
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  addLabel: string;
}) {
  // Kept here, not re-read from `value`: one empty box joins to "" and would vanish otherwise.
  const [items, setItems] = useState(() => (value === "" ? [] : value.split("\n")));
  const listRef = useRef<HTMLOListElement>(null);
  const focusAt = (index: number) =>
    requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLTextAreaElement>("textarea")[index]?.focus());
  const save = (next: string[]) => {
    setItems(next);
    onChange(next.join("\n"));
  };

  function insertAfter(index: number) {
    save([...items.slice(0, index + 1), "", ...items.slice(index + 1)]);
    focusAt(index + 1);
  }
  function remove(index: number) {
    save(items.filter((_, i) => i !== index));
    focusAt(Math.max(0, index - 1));
  }

  return (
    <section className="grid gap-2" aria-label={label}>
      {hideLabel ? null : <h3 className="text-sm font-semibold">{label}</h3>}
      {items.length ? (
        <ol ref={listRef} className="grid gap-1.5">
          {items.map((item, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="w-6 shrink-0 pt-2 text-right text-sm text-muted-foreground tabular-nums">{index + 1}.</span>
              {/* Grows to fit long items (e.g. payment terms) instead of cutting them off. */}
              <textarea aria-label={`${label} ${index + 1}`} value={item} maxLength={300} rows={1} placeholder={index === 0 ? placeholder : undefined}
                className="field-sizing-content min-h-9 max-sm:min-h-11 w-full min-w-0 resize-none rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                onChange={(e) => save(items.map((entry, i) => (i === index ? e.target.value.replace(/\n/g, " ") : entry)))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); insertAfter(index); }
                  else if (e.key === "Backspace" && item === "") { e.preventDefault(); remove(index); }
                }} />
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                className="shrink-0 text-muted-foreground hover:text-danger" onClick={() => remove(index)}>
                <X />
              </Button>
            </li>
          ))}
        </ol>
      ) : null}
      <Button type="button" variant="ghost" size="sm" className="justify-self-start text-primary"
        onClick={() => { save([...items, ""]); focusAt(items.length); }}>
        <Plus /> {addLabel}
      </Button>
    </section>
  );
}
