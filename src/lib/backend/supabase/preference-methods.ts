// Live backend: labels, contacts, settings, signatures and templates.
import type { Session } from "@supabase/supabase-js";
import type {
  MailBackend,
  Settings,
  Signature,
  Template,
  UserSession,
} from "../types.ts";
import { supabase } from "./client.ts";
import {
  labelFromRow,
  settingsFromRow,
  settingsToLocal,
  settingsToRow,
  string,
  type Row,
} from "./map.ts";
import { checked, readRow, TABLE, readRows, required } from "./db-requests.ts";
import { quoted, pattern } from "./message-query.ts";
import {
  readLocalSettings,
  localSettingsKey,
  templateFromRow,
  textFromHtml,
} from "./local-data.ts";

export function preferenceMethods({
  requireSession,
  notify,
}: {
  requireSession: () => Promise<{ session: Session; user: UserSession }>;
  notify: () => void;
}): Pick<
  MailBackend,
  | "listLabels"
  | "createLabel"
  | "updateLabel"
  | "deleteLabel"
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
    async listLabels() {
      await requireSession();
      const labels = await readRows(
        supabase.from(TABLE.labels).select("*").order("name"),
      );
      return labels
        .filter((label) => label.system_key !== "account_mail")
        .map(labelFromRow);
    },
    async createLabel(name, color) {
      const auth = await requireSession();
      const label = required(
        await readRow(
          supabase
            .from(TABLE.labels)
            .insert({ name: name.trim(), color, created_by: auth.user.userId })
            .select("*")
            .single(),
        ),
      );
      notify();
      return labelFromRow(label);
    },
    async updateLabel(id, patch) {
      await requireSession();
      const value: Row = {};
      if (patch.name !== undefined) {
        if (!patch.name.trim()) throw new Error("invalid:label-name");
        value.name = patch.name.trim();
      }
      if (patch.color !== undefined) value.color = patch.color;
      const label = required(
        await readRow(
          Object.keys(value).length
            ? supabase
                .from(TABLE.labels)
                .update(value)
                .eq("id", id)
                .select("*")
                .maybeSingle()
            : supabase
                .from(TABLE.labels)
                .select("*")
                .eq("id", id)
                .maybeSingle(),
        ),
      );
      notify();
      return labelFromRow(label);
    },
    async deleteLabel(id) {
      await requireSession();
      const deleted = await readRows(
        supabase.from(TABLE.labels).delete().eq("id", id).select("id"),
      );
      if (!deleted.length) throw new Error("not-found");
      notify();
    },
    async suggestContacts(prefix) {
      await requireSession();
      let query = supabase
        .from(TABLE.contacts)
        .select("email,display_name,last_used_at");
      if (prefix.trim()) {
        const value = quoted(pattern(prefix.trim()));
        query = query.or(`email.ilike.${value},display_name.ilike.${value}`);
      }
      return (
        await readRows(
          query.order("last_used_at", { ascending: false }).limit(200),
        )
      ).map((contact) => ({
        address: string(contact.email),
        name: string(contact.display_name),
        lastUsedAt: string(contact.last_used_at) || undefined,
      }));
    },
    async getSettings() {
      const auth = await requireSession();
      const settings = await readRow(
        supabase
          .from(TABLE.settings)
          .select("*")
          .eq("user_id", auth.user.userId)
          .maybeSingle(),
      );
      return settingsFromRow(
        settings ?? {},
        readLocalSettings(auth.user.userId),
      );
    },
    async saveSettings(settings: Settings) {
      const auth = await requireSession();
      // Re-read before merging so legacy fields absent from Settings are preserved.
      const previous = await readRow(
        supabase
          .from(TABLE.settings)
          .select("*")
          .eq("user_id", auth.user.userId)
          .maybeSingle(),
      );
      await checked(
        supabase
          .from(TABLE.settings)
          .upsert(
            {
              ...settingsToRow(settings, previous ?? {}),
              user_id: auth.user.userId,
            },
            { onConflict: "user_id" },
          )
          .select("*")
          .single(),
      );
      // The remote save succeeded; a blocked or full localStorage only loses the local preferences cache.
      try {
        window.localStorage.setItem(
          localSettingsKey(auth.user.userId),
          JSON.stringify(settingsToLocal(settings)),
        );
      } catch {
        /* Ignored on purpose. */
      }
      notify();
    },
    async listSignatures() {
      const auth = await requireSession();
      const signatures = await readRows(
        supabase
          .from(TABLE.signatures)
          .select("*")
          .order("is_default", { ascending: false })
          .order("name"),
      );
      if (signatures.length)
        return signatures.map((signature) => ({
          id: string(signature.id),
          mailboxId: string(signature.account_id),
          html: string(signature.html_body),
          isDefault: signature.is_default === true,
        }));
      const settings = await readRow(
        supabase
          .from(TABLE.settings)
          .select("signature_html")
          .eq("user_id", auth.user.userId)
          .maybeSingle(),
      );
      return settings?.signature_html
        ? [
            {
              id: "legacy",
              mailboxId: "",
              html: string(settings.signature_html),
              isDefault: true,
            },
          ]
        : [];
    },
    async saveSignature(signature: Signature) {
      const auth = await requireSession();
      const id =
        signature.id && signature.id !== "legacy" ? signature.id : undefined;
      const previous = id
        ? await readRow(
            supabase
              .from(TABLE.signatures)
              .select("id,name")
              .eq("id", id)
              .maybeSingle(),
          )
        : null;
      const now = new Date().toISOString();
      const accountId = signature.mailboxId || null;
      if (signature.isDefault) {
        let query = supabase
          .from(TABLE.signatures)
          .update({ is_default: false, updated_at: now })
          .eq("user_id", auth.user.userId);
        query = accountId
          ? query.eq("account_id", accountId)
          : query.is("account_id", null);
        await checked(query);
      }
      const value = {
        user_id: auth.user.userId,
        account_id: accountId,
        name: string(previous?.name) || "Signature",
        html_body: signature.html,
        is_default: signature.isDefault,
        updated_at: now,
      };
      await checked(
        previous
          ? supabase
              .from(TABLE.signatures)
              .update(value)
              .eq("id", id!)
              .select("id")
              .single()
          : supabase
              .from(TABLE.signatures)
              .insert({ ...value, ...(id ? { id } : {}) })
              .select("id")
              .single(),
      );
      notify();
    },
    async listTemplates() {
      await requireSession();
      return (
        await readRows(supabase.from(TABLE.templates).select("*").order("name"))
      ).map(templateFromRow);
    },
    async saveTemplate(template: Template) {
      const auth = await requireSession();
      const previous = template.id
        ? await readRow(
            supabase
              .from(TABLE.templates)
              .select("*")
              .eq("id", template.id)
              .maybeSingle(),
          )
        : null;
      const value = {
        name: template.name,
        subject: template.subject,
        text_body: textFromHtml(template.html),
        html_body: template.html,
        updated_at: new Date().toISOString(),
      };
      const saved = required(
        await readRow(
          previous
            ? supabase
                .from(TABLE.templates)
                .update(value)
                .eq("id", template.id)
                .select("*")
                .single()
            : supabase
                .from(TABLE.templates)
                .insert({
                  ...value,
                  created_by: auth.user.userId,
                  ...(template.id ? { id: template.id } : {}),
                })
                .select("*")
                .single(),
        ),
      );
      notify();
      return templateFromRow(saved);
    },
    async deleteTemplate(id) {
      await requireSession();
      const deleted = await readRows(
        supabase.from(TABLE.templates).delete().eq("id", id).select("id"),
      );
      if (!deleted.length) throw new Error("not-found");
      notify();
    },
  };
}
