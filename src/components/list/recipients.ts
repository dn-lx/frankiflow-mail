// The "To" line of a row in Sent / Drafts / Scheduled, or of an outbound-only
// thread in any view. Used by ThreadList.

import type { ThreadSummary } from "@/lib/backend/types";
import { otherParticipants, type OwnIdentity } from "@/lib/mail/threads";
import type { ThreadExtras } from "./use-thread-list";

interface Options {
  extras: Record<string, ThreadExtras>;
  /** True in folders that show recipients instead of the sender. */
  toMode: boolean;
  ownMailboxes?: readonly OwnIdentity[] | null;
}

/** undefined: show the sender; null: recipients not known yet; string: the recipient names. */
export function recipientsFor(
  th: ThreadSummary,
  { extras, toMode, ownMailboxes }: Options,
): string | null | undefined {
  const hasExtras = Object.prototype.hasOwnProperty.call(extras, th.id);
  const fetched = extras[th.id]?.recipients;
  if (fetched !== undefined) return fetched.length ? fetched.join(", ") : "";
  if (hasExtras && !toMode) return undefined;
  const ownOnly =
    !!ownMailboxes &&
    otherParticipants(th.participants, ownMailboxes).length === 0;
  if (toMode || ownOnly) {
    const others = otherParticipants(th.participants, ownMailboxes ?? []);
    if (others.length && ownMailboxes) return others.join(", ");
    return null;
  }
  return undefined;
}
