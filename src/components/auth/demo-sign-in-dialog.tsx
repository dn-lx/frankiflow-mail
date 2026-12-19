"use client";

// The dialog that asks for a demo user's password. Used by DemoAdminView.

import { useApp } from "@/components/providers/app-provider";
import { Button, Dialog } from "@/components/ui";
import { PasswordField } from "./password-field";
import type { DemoSignIn } from "./use-demo-sign-in";
import styles from "./demo-admin-view.module.css";

export function DemoSignInDialog({ signIn }: { signIn: DemoSignIn }) {
  const { t } = useApp();
  const { signInTarget, setSignInTarget, signInError, setSignInError } = signIn;

  return (
    <Dialog
      open={signInTarget !== null}
      onClose={() => setSignInTarget(null)}
      title={t("demoAdmin.passwordDialogTitle", {
        email: signInTarget?.email ?? "",
      })}
      description={t("demoAdmin.passwordDialogDesc")}
      closeLabel={t("common.close")}
    >
      <form
        id="demo-signin-form"
        className={styles.dialogForm}
        onSubmit={signIn.handleConfirmSignInDialog}
      >
        {signInTarget?.email.toLowerCase() === "demo@frankiflow.de" && (
          <div className={styles.demoHintRow}>
            <span>{t("demoAdmin.passwordDialogDemoHint")}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                signIn.setSignInPassword("demo1234");
                setSignInError(null);
              }}
            >
              {t("auth.login.fillDemo")}
            </Button>
          </div>
        )}

        {signInError && (
          <div className={styles.errorAlert} role="alert">
            {signInError}
          </div>
        )}

        <PasswordField
          label={t("auth.login.password")}
          value={signIn.signInPassword}
          onChange={(e) => {
            signIn.setSignInPassword(e.target.value);
            if (signInError) setSignInError(null);
          }}
          autoComplete="current-password"
          required
          showLabel={t("auth.login.showPassword")}
          hideLabelText={t("auth.login.hidePassword")}
        />

        <div className={styles.dialogFooterBtns}>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSignInTarget(null)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={signIn.signingInEmail === signInTarget?.email}
          >
            {t("auth.login.submit")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
