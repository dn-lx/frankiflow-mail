// Demo backend: changing messages and labels.
import type {
  Label,
  MailBackend,
  Message,
  MessagePatch,
  UserSession,
} from "../types.ts";
import {
  generateId,
  saveState,
  type DemoState,
  type DemoUserRecord,
} from "./store.ts";
import { pruneUnusedCustomAttachments } from "./outgoing-attachments.ts";
import { ALLOWED_MOVE_FOLDERS } from "./constants.ts";

export function messageMethods({
  maybeDelay,
  mutate,
  ensureStateUnlocked,
  requireUser,
  getVisibleMailboxIds,
  store,
  notify,
  ensureState,
}: {
  maybeDelay: () => Promise<void>;
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
  ensureStateUnlocked: () => Promise<DemoState>;
  requireUser: (state: DemoState) => {
    session: UserSession;
    user: DemoUserRecord;
  };
  getVisibleMailboxIds: (state: DemoState, user: DemoUserRecord) => Set<string>;
  store: Storage;
  notify: () => void;
  ensureState: () => Promise<DemoState>;
}): Pick<
  MailBackend,
  | "updateMessages"
  | "deleteForever"
  | "listLabels"
  | "createLabel"
  | "deleteLabel"
  | "updateLabel"
> {
  return {
    async updateMessages(
      messageIds: string[],
      patch: MessagePatch,
    ): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        const visibleIds = getVisibleMailboxIds(state, user);

        const targets: Message[] = [];
        for (const id of messageIds) {
          const msg = state.messages.find((m) => m.id === id);
          if (!msg || !visibleIds.has(msg.mailboxId)) {
            throw new Error("not-found");
          }
          targets.push(msg);
        }

        if (patch.folder !== undefined) {
          if (patch.folder === "drafts") {
            if (targets.some((m) => m.direction !== "draft")) {
              throw new Error("invalid:folder");
            }
          } else if (!ALLOWED_MOVE_FOLDERS.has(patch.folder)) {
            throw new Error("invalid:folder");
          }

          if (patch.folder === "snoozed") {
            if (
              typeof patch.snoozedUntil !== "string" ||
              patch.snoozedUntil.trim().length === 0 ||
              Number.isNaN(Date.parse(patch.snoozedUntil))
            ) {
              throw new Error("invalid:snoozed-until");
            }
          }
        }

        if (patch.labelIdsAdd && patch.labelIdsAdd.length > 0) {
          const validLabelIds = new Set(state.labels.map((l) => l.id));
          for (const lid of patch.labelIdsAdd) {
            if (!validLabelIds.has(lid)) {
              throw new Error("invalid:label");
            }
          }
        }

        const nowIso = new Date().toISOString();
        for (const msg of targets) {
          if (patch.isRead !== undefined) msg.isRead = patch.isRead;
          if (patch.isStarred !== undefined) msg.isStarred = patch.isStarred;
          if (patch.isPinned !== undefined) msg.isPinned = patch.isPinned;
          if (patch.priority !== undefined) msg.priority = patch.priority;
          if (patch.folder !== undefined) {
            msg.folder = patch.folder;
            if (patch.folder === "snoozed") {
              msg.snoozedUntil = patch.snoozedUntil as string;
            } else {
              delete msg.snoozedUntil;
            }
          } else if (patch.snoozedUntil !== undefined) {
            if (patch.snoozedUntil === null) {
              delete msg.snoozedUntil;
            } else {
              msg.snoozedUntil = patch.snoozedUntil;
            }
          }
          if (patch.labelIdsAdd && patch.labelIdsAdd.length > 0) {
            const set = new Set(msg.labelIds);
            for (const lid of patch.labelIdsAdd) set.add(lid);
            msg.labelIds = Array.from(set);
          }
          if (patch.labelIdsRemove && patch.labelIdsRemove.length > 0) {
            const removeSet = new Set(patch.labelIdsRemove);
            msg.labelIds = msg.labelIds.filter((lid) => !removeSet.has(lid));
          }
          msg.updatedAt = nowIso;
        }

        saveState(store, state);
        notify();
      });
    },
    async deleteForever(messageIds: string[]): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        const visibleIds = getVisibleMailboxIds(state, user);

        const deleteSet = new Set<string>();
        const removedAttIds: string[] = [];
        for (const id of messageIds) {
          const msg = state.messages.find((m) => m.id === id);
          if (!msg || !visibleIds.has(msg.mailboxId)) {
            throw new Error("not-found");
          }
          if (msg.folder !== "trash" && msg.folder !== "spam") {
            throw new Error("permission:denied");
          }
          deleteSet.add(id);
          for (const att of msg.attachments) {
            removedAttIds.push(att.id);
          }
        }

        state.messages = state.messages.filter((m) => !deleteSet.has(m.id));
        pruneUnusedCustomAttachments(state, removedAttIds);
        saveState(store, state);
        notify();
      });
    },
    async listLabels(): Promise<Label[]> {
      const state = await ensureState();
      requireUser(state);
      return state.labels.map((l) => ({ ...l }));
    },
    async createLabel(name: string, color: string): Promise<Label> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        requireUser(state);
        const label: Label = {
          id: `lbl-${generateId()}`,
          name: name.trim(),
          color,
        };
        state.labels.push(label);
        saveState(store, state);
        notify();
        return { ...label };
      });
    },
    async deleteLabel(id: string): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        requireUser(state);
        const idx = state.labels.findIndex((l) => l.id === id);
        if (idx === -1) throw new Error("not-found");
        state.labels.splice(idx, 1);
        for (const m of state.messages) {
          if (m.labelIds.includes(id)) {
            m.labelIds = m.labelIds.filter((lid) => lid !== id);
          }
        }
        saveState(store, state);
        notify();
      });
    },
    async updateLabel(
      id: string,
      patch: { name?: string; color?: string },
    ): Promise<Label> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        requireUser(state);
        const label = state.labels.find((l) => l.id === id);
        if (!label) throw new Error("not-found");
        if (patch.name !== undefined) {
          const name = patch.name.trim();
          if (!name) throw new Error("invalid:label-name");
          label.name = name;
        }
        if (patch.color !== undefined) label.color = patch.color;
        saveState(store, state);
        notify();
        return { ...label };
      });
    },
  };
}
