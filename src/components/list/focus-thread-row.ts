// Moves keyboard focus to a thread's row in the list. Used by ThreadList and, through
// its export, by the mail screen.

/** Focuses (and scrolls to) the row link of a thread, if rendered. */
export function focusThreadRow(id: string): boolean {
  const el = document.querySelector<HTMLElement>(
    `[data-thread-link="${CSS.escape(id)}"]`,
  );
  if (!el) return false;
  el.focus();
  el.scrollIntoView({ block: "nearest" });
  return true;
}
