"use client";

// The form that creates a new demo user. Used by DemoAdminView.

import { useApp } from "@/components/providers/app-provider";
import { Button, Checkbox, Select, TextField } from "@/components/ui";
import { PasswordField } from "./password-field";
import type { DemoCreateUser } from "./use-demo-create-user";
import styles from "./demo-admin-view.module.css";

interface DemoCreateUserFormProps {
  form: DemoCreateUser;
  availableMailboxes: string[];
}

export function DemoCreateUserForm({
  form,
  availableMailboxes,
}: DemoCreateUserFormProps) {
  const { t } = useApp();
  const { creating } = form;
  const trimmedEmailPreview = form.email.trim().toLowerCase();

  return (
    <form
      className={styles.createForm}
      onSubmit={form.handleCreateUser}
      noValidate
    >
      <div className={styles.formGrid}>
        <TextField
          label={t("demoAdmin.nameLabel")}
          name="name"
          placeholder={t("demoAdmin.namePlaceholder")}
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          required
          disabled={creating}
        />
        <TextField
          label={t("demoAdmin.emailLabel")}
          type="email"
          name="email"
          placeholder={t("demoAdmin.emailPlaceholder")}
          value={form.email}
          onChange={(e) => form.setEmail(e.target.value)}
          required
          disabled={creating}
        />
      </div>

      <div className={styles.formGrid}>
        <PasswordField
          label={t("demoAdmin.passwordLabel")}
          name="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => form.setPassword(e.target.value)}
          required
          disabled={creating}
          showLabel={t("auth.login.showPassword")}
          hideLabelText={t("auth.login.hidePassword")}
        />

        <Select
          label={t("demoAdmin.roleLabel")}
          name="role"
          value={form.role}
          onChange={(e) =>
            form.setRole(e.target.value === "admin" ? "admin" : "member")
          }
          disabled={creating}
          options={[
            { value: "member", label: t("demoAdmin.roleMember") },
            { value: "admin", label: t("demoAdmin.roleAdmin") },
          ]}
        />
      </div>

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>
          {t("demoAdmin.mailboxesLabel")}
        </legend>
        <div className={styles.checkboxList}>
          {availableMailboxes.map((addr) => (
            <Checkbox
              key={addr}
              label={addr}
              checked={form.selectedMailboxes.includes(addr)}
              onChange={(e) => form.toggleMailbox(addr, e.target.checked)}
              disabled={creating}
            />
          ))}
          <Checkbox
            label={
              trimmedEmailPreview
                ? t("demoAdmin.newPersonalMailboxWithEmail", {
                    email: trimmedEmailPreview,
                  })
                : t("demoAdmin.newPersonalMailbox")
            }
            checked={form.newPersonalMailbox}
            onChange={(e) => form.setNewPersonalMailbox(e.target.checked)}
            disabled={creating}
          />
        </div>
      </fieldset>

      <div className={styles.formActions}>
        <Button type="submit" variant="primary" icon="plus" loading={creating}>
          {t("demoAdmin.createSubmit")}
        </Button>
      </div>
    </form>
  );
}
