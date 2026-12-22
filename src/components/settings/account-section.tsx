"use client";

// Settings: password and sign-out.
import Link from "next/link";
import { Badge, Button } from "@/components/ui";
import { PasswordField } from "@/components/auth/password-field";
import { PhoneNotifications } from "./phone-notifications";
import "./strings";
import styles from "./settings-styles";
import type { TranslateVars } from "../../lib/i18n";
import type { UserSession } from "../../lib/backend/types";
import type { Mode } from "../../lib/backend";
import type { MouseEvent, FormEvent, Dispatch, SetStateAction } from "react";

export function AccountSection({
  t,
  signingOut,
  handleSignOutClick,
  session,
  mode,
  handleNavigateClick,
  handleChangePassword,
  minPasswordLength,
  passwordError,
  newPassword,
  setNewPassword,
  setPasswordError,
  savingPassword,
  repeatPassword,
  setRepeatPassword,
  strength,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  signingOut: boolean;
  handleSignOutClick: () => void;
  session: UserSession;
  mode: Mode;
  handleNavigateClick: (e: MouseEvent<HTMLAnchorElement>, href: string) => void;
  handleChangePassword: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  minPasswordLength: number;
  passwordError: string | null;
  newPassword: string;
  setNewPassword: Dispatch<SetStateAction<string>>;
  setPasswordError: Dispatch<SetStateAction<string | null>>;
  savingPassword: boolean;
  repeatPassword: string;
  setRepeatPassword: Dispatch<SetStateAction<string>>;
  strength: {
    score: 0 | 2 | 1 | 3;
    key:
      | "settings.account.strengthWeak"
      | "settings.account.strengthFair"
      | "settings.account.strengthGood"
      | "settings.account.strengthStrong";
  };
}) {
  return (
    <section
      id="settings-section-account"
      className={styles.sectionCard}
      aria-labelledby="heading-account"
    >
      <div className={styles.sectionHeaderRow}>
        <h2 id="heading-account" className={styles.sectionTitle}>
          {t("settings.section.account")}
        </h2>
        <Button
          variant="secondary"
          icon="logout"
          loading={signingOut}
          onClick={handleSignOutClick}
        >
          {t("auth.signOut")}
        </Button>
      </div>

      <dl className={styles.accountMeta}>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>
            {t("settings.account.emailLabel")}
          </dt>
          <dd className={styles.metaValue}>{session?.email ?? "—"}</dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>
            {t("settings.account.modeLabel")}
          </dt>
          <dd className={styles.metaValue}>
            <Badge tone={mode === "demo" ? "accent" : "success"}>
              {t(
                mode === "demo"
                  ? "settings.account.modeDemo"
                  : "settings.account.modeLive",
              )}
            </Badge>
          </dd>
        </div>
        <div className={styles.metaItem}>
          <dt className={styles.metaLabel}>
            {t("settings.account.roleLabel")}
          </dt>
          <dd className={styles.metaValue}>
            <Badge tone="neutral" className={styles.rolePill}>
              {t(
                session?.role === "admin"
                  ? "settings.account.roleAdmin"
                  : "settings.account.roleMember",
              )}
            </Badge>
          </dd>
        </div>
      </dl>

      {mode === "demo" && (
        <div>
          <Link
            prefetch={false}
            href="/demo-admin/"
            className={styles.demoAdminLink}
            onClick={(e) => handleNavigateClick(e, "/demo-admin/")}
          >
            {t("settings.account.demoUsersLink")} →
          </Link>
        </div>
      )}

      {mode === "live" && session?.userId && (
        <>
          <hr className={styles.divider} />
          <PhoneNotifications key={session.userId} userId={session.userId} />
        </>
      )}

      <hr className={styles.divider} />

      <form
        className={styles.passwordForm}
        onSubmit={handleChangePassword}
        noValidate
      >
        <h3 className={styles.subHeading}>
          {t("settings.account.passwordHeading")}
        </h3>
        <p className={styles.sectionDesc}>
          {t("settings.account.passwordMinHint", { min: minPasswordLength })}
        </p>

        {passwordError && (
          <div className={styles.inlineError} role="alert">
            {passwordError}
          </div>
        )}

        <div className={styles.fieldsGrid}>
          <PasswordField
            label={t("settings.account.newPassword")}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (passwordError) setPasswordError(null);
            }}
            disabled={savingPassword}
            showLabel={t("settings.account.showPassword")}
            hideLabelText={t("settings.account.hidePassword")}
          />

          <PasswordField
            label={t("settings.account.repeatPassword")}
            autoComplete="new-password"
            value={repeatPassword}
            onChange={(e) => {
              setRepeatPassword(e.target.value);
              if (passwordError) setPasswordError(null);
            }}
            disabled={savingPassword}
            showLabel={t("settings.account.showPassword")}
            hideLabelText={t("settings.account.hidePassword")}
          />
        </div>

        {newPassword.length > 0 && (
          <div className={styles.strengthBox} role="status">
            <div className={styles.strengthMeter} aria-hidden="true">
              <span
                className={[
                  styles.strengthBar,
                  styles[`strengthLevel${strength.score}`],
                ]
                  .filter(Boolean)
                  .join(" ")}
              />
            </div>
            <span className={styles.strengthText}>
              {t("settings.account.strengthLabel", {
                level: t(strength.key, { min: minPasswordLength }),
              })}
            </span>
          </div>
        )}

        <div className={styles.actionRow}>
          <Button type="submit" variant="primary" loading={savingPassword}>
            {t("settings.account.passwordSaveBtn")}
          </Button>
        </div>
      </form>
    </section>
  );
}
