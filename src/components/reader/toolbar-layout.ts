// Decides how many buttons fit in the reader's toolbar, and when keys must be ignored.

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Toolbar visibility stage based on container width and viewport width:
 * - stage 0 (phone < 600px viewport or very narrow container < 360px):
 *   Back, Archive, Delete, Star + "⋮"
 * - stage 1 (360..439px container): + Snooze
 * - stage 2 (440..519px container): + Mark unread
 * - stage 3 (520..599px container): + Spam
 * - stage 4 (>= 600px container): + Move & Labels (all actions fit)
 */
export type ToolbarStage = 0 | 1 | 2 | 3 | 4;

// The narrower the column, the more toolbar buttons move into the "more" menu.
export function computeToolbarStage(containerWidth: number, viewportWidth: number): ToolbarStage {
  if (viewportWidth < 600 || containerWidth < 360) return 0;
  if (containerWidth < 440) return 1;
  if (containerWidth < 520) return 2;
  if (containerWidth < 600) return 3;
  return 4;
}
