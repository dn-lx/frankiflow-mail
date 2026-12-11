// Demo backend: reading mailboxes and conversations.
import type {
  Folder,
  MailBackend,
  Mailbox,
  Message,
  ThreadQuery,
  ThreadSummary,
  UserSession,
} from "../types.ts";
import { matchesSearch, parseSearch } from "./search.ts";
import { type DemoState, type DemoUserRecord } from "./store.ts";
import {
  messageTimestamp,
  highestPriority,
  compareThreadsDesc,
} from "./message-helpers.ts";

export function threadMethods({
  ensureState,
  requireUser,
  getVisibleMailboxIds,
  maybeDelay,
  messageMatchesFolder,
}: {
  ensureState: () => Promise<DemoState>;
  requireUser: (state: DemoState) => {
    session: UserSession;
    user: DemoUserRecord;
  };
  getVisibleMailboxIds: (state: DemoState, user: DemoUserRecord) => Set<string>;
  maybeDelay: () => Promise<void>;
  messageMatchesFolder: (m: Message, folder: Folder) => boolean;
}): Pick<
  MailBackend,
  "listMailboxes" | "listThreads" | "getThread" | "counts"
> {
  return {
    async listMailboxes(): Promise<Mailbox[]> {
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);
      return state.mailboxes
        .filter((mb) => visibleIds.has(mb.id))
        .map((mb) => ({ ...mb }));
    },
    async listThreads(
      q: ThreadQuery,
    ): Promise<{ threads: ThreadSummary[]; nextBefore?: string }> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);

      const visibleMessages = state.messages.filter((m) => {
        if (!visibleIds.has(m.mailboxId)) return false;
        if (q.mailboxId && m.mailboxId !== q.mailboxId) return false;
        return true;
      });

      const byThread = new Map<string, Message[]>();
      for (const msg of visibleMessages) {
        const list = byThread.get(msg.threadId);
        if (list) {
          list.push(msg);
        } else {
          byThread.set(msg.threadId, [msg]);
        }
      }

      const labelsByName = new Map<string, string>();
      for (const lbl of state.labels) {
        labelsByName.set(lbl.name, lbl.id);
      }

      const parsedSearch =
        q.search && q.search.trim().length > 0 ? parseSearch(q.search) : null;

      const summaries: ThreadSummary[] = [];

      // Trash, spam and drafts are listed by their own messages. Every other
      // folder shows the whole conversation, minus trash, spam and drafts.
      const ownFolderOnly =
        q.folder === "trash" || q.folder === "spam" || q.folder === "drafts";

      for (const [threadId, msgs] of byThread.entries()) {
        const folderMsgs = msgs.filter((m) =>
          messageMatchesFolder(m, q.folder),
        );
        if (folderMsgs.length === 0) continue;
        if (
          q.labelId &&
          !folderMsgs.some((m) => m.labelIds.includes(q.labelId!))
        ) {
          continue;
        }
        if (
          parsedSearch &&
          !folderMsgs.some((m) => matchesSearch(m, parsedSearch, labelsByName))
        ) {
          continue;
        }

        const conversationMsgs = ownFolderOnly
          ? folderMsgs
          : msgs.filter(
              (m) =>
                m.folder !== "trash" &&
                m.folder !== "spam" &&
                m.direction !== "draft",
            );
        // A thread listed in a folder always has at least its folder messages.
        const summaryMsgs =
          conversationMsgs.length > 0 ? conversationMsgs : folderMsgs;

        const sorted = [...summaryMsgs].sort((a, b) => {
          const tsA = messageTimestamp(a);
          const tsB = messageTimestamp(b);
          if (tsA !== tsB) return tsA < tsB ? -1 : 1;
          if (a.id !== b.id) return a.id < b.id ? -1 : 1;
          return 0;
        });
        const latest = sorted[sorted.length - 1];

        const participantSet = new Set<string>();
        const labelSet = new Set<string>();
        const mailboxSet = new Set<string>();
        let unreadCount = 0;

        for (const m of sorted) {
          participantSet.add(m.from.name || m.from.address);
          if (!m.isRead) unreadCount += 1;
          for (const lid of m.labelIds) labelSet.add(lid);
          mailboxSet.add(m.mailboxId);
        }

        // Flags keep the folder messages in the mix, so e.g. a starred trash
        // message still marks the thread as starred in the starred list.
        const flagMsgs = [...sorted, ...folderMsgs];

        summaries.push({
          id: threadId,
          subject: latest.subject,
          lastMessageAt: messageTimestamp(latest),
          messageCount: sorted.length,
          unreadCount,
          participants: Array.from(participantSet),
          preview: latest.preview,
          isStarred: flagMsgs.some((m) => m.isStarred),
          isPinned: flagMsgs.some((m) => m.isPinned),
          priority: highestPriority(flagMsgs),
          hasAttachments: flagMsgs.some(
            (m) => m.hasAttachments || m.attachments.length > 0,
          ),
          labelIds: Array.from(labelSet),
          mailboxIds: Array.from(mailboxSet),
          latestMessageId: latest.id,
        });
      }

      // One ordering (pinned first, then newest first) paginated as a whole,
      // so pinned threads beyond the first page are returned too.
      const ordered = [
        ...summaries.filter((t) => t.isPinned).sort(compareThreadsDesc),
        ...summaries.filter((t) => !t.isPinned).sort(compareThreadsDesc),
      ];

      const limit = Math.max(1, q.limit ?? 50);
      let remaining = ordered;
      if (q.before) {
        // Cursor: `P|<iso>|<id>` (pinned) or `U|<iso>|<id>`; a bare `<iso>|<id>` is unpinned.
        const parts = q.before.split("|");
        const tagged = parts[0] === "P" || parts[0] === "U";
        const cursorPinned = tagged && parts[0] === "P";
        const cursorIso = (tagged ? parts[1] : parts[0]) ?? "";
        const cursorId = (tagged ? parts.slice(2) : parts.slice(1)).join("|");
        remaining = ordered.filter((t) => {
          if (t.isPinned !== cursorPinned) return cursorPinned;
          if (t.lastMessageAt !== cursorIso) return t.lastMessageAt < cursorIso;
          return t.id < cursorId;
        });
      }
      const page = remaining.slice(0, limit);
      const last = page[page.length - 1];
      const nextBefore =
        remaining.length > limit && last
          ? `${last.isPinned ? "P" : "U"}|${last.lastMessageAt}|${last.id}`
          : undefined;

      return { threads: page, nextBefore };
    },
    async getThread(threadId: string): Promise<Message[]> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);

      const visible = state.messages.filter(
        (m) => m.threadId === threadId && visibleIds.has(m.mailboxId),
      );
      if (visible.length === 0) {
        throw new Error("not-found");
      }

      return [...visible]
        .sort((a, b) => messageTimestamp(a).localeCompare(messageTimestamp(b)))
        .map((m) => ({
          ...m,
          from: { ...m.from },
          to: [...m.to],
          cc: [...m.cc],
          bcc: [...m.bcc],
          attachments: m.attachments.map((a) => ({ ...a })),
          labelIds: [...m.labelIds],
        }));
    },
    async counts(mailboxId?: string): Promise<Partial<Record<Folder, number>>> {
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);

      const msgs = state.messages.filter((m) => {
        if (!visibleIds.has(m.mailboxId)) return false;
        if (mailboxId && m.mailboxId !== mailboxId) return false;
        return true;
      });

      const result: Partial<Record<Folder, number>> = {
        inbox: 0,
        sent: 0,
        drafts: 0,
        scheduled: 0,
        snoozed: 0,
        archive: 0,
        spam: 0,
        trash: 0,
        starred: 0,
        all: 0,
      };

      // Unread messages per folder, with the same folder predicate as listThreads.
      const folders = Object.keys(result) as Folder[];
      for (const m of msgs) {
        if (m.isRead) continue;
        for (const folder of folders) {
          if (messageMatchesFolder(m, folder)) {
            result[folder] = (result[folder] ?? 0) + 1;
          }
        }
      }

      return result;
    },
  };
}
