// Demo backend: contacts, settings, signatures and templates.
import type {
  Contact,
  MailBackend,
  Settings,
  Signature,
  Template,
  UserSession,
} from "../types.ts";
import {
  generateId,
  saveState,
  type DemoState,
  type DemoUserRecord,
} from "./store.ts";
import { messageTimestamp } from "./message-helpers.ts";

export function preferenceMethods({
  maybeDelay,
  ensureState,
  requireUser,
  getVisibleMailboxIds,
  ensureUserDefaults,
  mutate,
  ensureStateUnlocked,
  store,
  notify,
}: {
  maybeDelay: () => Promise<void>;
  ensureState: () => Promise<DemoState>;
  requireUser: (state: DemoState) => {
    session: UserSession;
    user: DemoUserRecord;
  };
  getVisibleMailboxIds: (state: DemoState, user: DemoUserRecord) => Set<string>;
  ensureUserDefaults: (state: DemoState, user: DemoUserRecord) => void;
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
  ensureStateUnlocked: () => Promise<DemoState>;
  store: Storage;
  notify: () => void;
}): Pick<
  MailBackend,
  | "suggestContacts"
  | "getSettings"
  | "saveSettings"
  | "listSignatures"
  | "saveSignature"
  | "listTemplates"
  | "saveTemplate"
  | "deleteTemplate"
> {
  return {
    async suggestContacts(prefix: string): Promise<Contact[]> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);

      const byAddr = new Map<string, Contact>();

      const upsert = (addr: string, name: string, ts?: string): void => {
        const cleanAddr = addr.trim();
        if (!cleanAddr) return;
        const key = cleanAddr.toLowerCase();
        const existing = byAddr.get(key);
        if (!existing) {
          byAddr.set(key, {
            address: cleanAddr,
            name: name.trim() || cleanAddr,
            lastUsedAt: ts,
          });
          return;
        }
        if (name.trim() && existing.name === existing.address) {
          existing.name = name.trim();
        }
        if (ts && (!existing.lastUsedAt || ts > existing.lastUsedAt)) {
          existing.lastUsedAt = ts;
        }
      };

      for (const c of state.contacts) {
        upsert(c.address, c.name, c.lastUsedAt);
      }

      for (const m of state.messages) {
        if (!visibleIds.has(m.mailboxId)) continue;
        const ts = messageTimestamp(m);
        upsert(m.from.address, m.from.name, ts);
        for (const addr of [...m.to, ...m.cc, ...m.bcc]) {
          upsert(addr, "", ts);
        }
      }

      const needle = prefix.trim().toLowerCase();
      const all = Array.from(byAddr.values());
      const matched = needle
        ? all.filter(
            (c) =>
              c.address.toLowerCase().includes(needle) ||
              c.name.toLowerCase().includes(needle),
          )
        : all;

      matched.sort((a, b) => {
        if (needle) {
          const aPrefix =
            a.address.toLowerCase().startsWith(needle) ||
            a.name.toLowerCase().startsWith(needle);
          const bPrefix =
            b.address.toLowerCase().startsWith(needle) ||
            b.name.toLowerCase().startsWith(needle);
          if (aPrefix !== bPrefix) return aPrefix ? -1 : 1;
        }
        const aTs = a.lastUsedAt ?? "";
        const bTs = b.lastUsedAt ?? "";
        return bTs.localeCompare(aTs);
      });

      return matched.slice(0, 8);
    },
    async getSettings(): Promise<Settings> {
      const state = await ensureState();
      const { user } = requireUser(state);
      ensureUserDefaults(state, user);
      return { ...state.settingsByUser[user.id] };
    },
    async saveSettings(s: Settings): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        state.settingsByUser[user.id] = { ...s };
        saveState(store, state);
        notify();
      });
    },
    async listSignatures(): Promise<Signature[]> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      ensureUserDefaults(state, user);
      return state.signaturesByUser[user.id].map((sig) => ({ ...sig }));
    },
    async saveSignature(s: Signature): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        ensureUserDefaults(state, user);
        const list = state.signaturesByUser[user.id];
        const idx = list.findIndex((item) => item.id === s.id);
        if (idx >= 0) {
          list[idx] = { ...s };
        } else {
          list.push({ ...s, id: s.id || generateId() });
        }
        saveState(store, state);
        notify();
      });
    },
    async listTemplates(): Promise<Template[]> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      ensureUserDefaults(state, user);
      return state.templatesByUser[user.id].map((t) => ({ ...t }));
    },
    async saveTemplate(t: Template): Promise<Template> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        ensureUserDefaults(state, user);
        const list = state.templatesByUser[user.id];
        const idx = list.findIndex((item) => item.id === t.id);
        const saved: Template = {
          id: t.id || generateId(),
          name: t.name,
          subject: t.subject,
          html: t.html,
        };
        if (idx >= 0) {
          list[idx] = saved;
        } else {
          list.push(saved);
        }
        saveState(store, state);
        notify();
        return { ...saved };
      });
    },
    async deleteTemplate(id: string): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        ensureUserDefaults(state, user);
        const list = state.templatesByUser[user.id];
        const idx = list.findIndex((t) => t.id === id);
        if (idx === -1) throw new Error("not-found");
        list.splice(idx, 1);
        saveState(store, state);
        notify();
      });
    },
  };
}
