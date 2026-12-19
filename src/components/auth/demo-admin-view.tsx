"use client";

// The demo-only admin screen: create fake users, give them mailboxes, or reset the
// demo data. It has no effect on real accounts.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setMode } from "@/lib/backend";
import { useApp } from "@/components/providers/app-provider";
import { Badge, Button, DemoBadge, Dialog, useToast } from "@/components/ui";
import { DemoCreateUserForm } from "./demo-create-user-form";
import { DemoSignInDialog } from "./demo-sign-in-dialog";
import { DemoUserList } from "./demo-user-list";
import { useDemoCreateUser } from "./use-demo-create-user";
import { useDemoSignIn } from "./use-demo-sign-in";
import { useDemoUsers } from "./use-demo-users";
import "./strings";
import styles from "./demo-admin-view.module.css";

export function DemoAdminView() {
  const { backend, mode, session, t, lang, setSettings, refreshSession } =
    useApp();
  const toast = useToast();
  const router = useRouter();

  const demoUsers = useDemoUsers();
  const createUser = useDemoCreateUser(demoUsers);
  const signIn = useDemoSignIn();

  // Reset confirmation dialog
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const setLanguage = (language: "de" | "en") => {
    // Never rejects; a failed save is rolled back and reported by the provider.
    void setSettings({ language });
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await backend.resetDemo();
      setResetOpen(false);
      createUser.resetCreateForm();
      signIn.setSignInTarget(null);
      signIn.setSignInError(null);
      toast({ message: t("demoAdmin.resetDoneToast"), tone: "success" });
      try {
        // The reset signs everyone out: without a session, go to the sign-in page.
        const fresh = await refreshSession();
        if (!fresh) {
          router.replace("/login/");
          return;
        }
        const freshUsers = await backend.listDemoUsers();
        demoUsers.setUsers(freshUsers);
      } catch {
        demoUsers.setLoadError(true);
      }
    } catch {
      toast({ message: t("common.error"), tone: "error" });
    } finally {
      setResetting(false);
    }
  };

  const backHref = session ? "/mail/" : "/login/";
  const backLabel = t(
    session ? "demoAdmin.backToMail" : "demoAdmin.backToLogin",
  );

  if (mode !== "demo") {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section
            className={styles.liveCard}
            aria-labelledby="demo-live-only-title"
          >
            <Badge tone="warning">Live</Badge>
            <h1 id="demo-live-only-title" className={styles.title}>
              {t("demoAdmin.liveOnlyTitle")}
            </h1>
            <p className={styles.subtitle}>{t("demoAdmin.liveOnlyText")}</p>
            <div className={styles.liveActions}>
              <Link
                prefetch={false}
                href={backHref}
                className={styles.backLink}
              >
                {backLabel}
              </Link>
              <Button variant="secondary" onClick={() => setMode("demo")}>
                {t("demoAdmin.switchToDemo")}
              </Button>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.topHeader}>
          <div className={styles.navRow}>
            <Link prefetch={false} href={backHref} className={styles.backLink}>
              ← {backLabel}
            </Link>
            <div
              className={styles.langSwitch}
              role="group"
              aria-label={t("auth.lang.label")}
            >
              <button
                type="button"
                className={[
                  styles.langBtn,
                  lang === "de" && styles.langBtnActive,
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-pressed={lang === "de"}
                onClick={() => setLanguage("de")}
              >
                {t("auth.lang.de")}
              </button>
              <button
                type="button"
                className={[
                  styles.langBtn,
                  lang === "en" && styles.langBtnActive,
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-pressed={lang === "en"}
                onClick={() => setLanguage("en")}
              >
                {t("auth.lang.en")}
              </button>
            </div>
          </div>

          <div className={styles.titleBlock}>
            <div className={styles.titleLine}>
              <h1 className={styles.title}>{t("demoAdmin.title")}</h1>
              <DemoBadge />
            </div>
            <p className={styles.subtitle}>{t("demoAdmin.subtitle")}</p>
            {session && (
              <p className={styles.sessionInfo}>
                {t("demoAdmin.signedInAs", { email: session.email })}
              </p>
            )}
          </div>
        </header>

        <section
          className={styles.sectionCard}
          aria-labelledby="demo-users-heading"
        >
          <div className={styles.sectionHeader}>
            <h2 id="demo-users-heading" className={styles.sectionTitle}>
              {t("demoAdmin.usersHeading")}
            </h2>
          </div>

          <DemoUserList
            demoUsers={demoUsers}
            signingInEmail={signIn.signingInEmail}
            onSignInAs={signIn.openSignInDialog}
          />
        </section>

        <section
          className={styles.sectionCard}
          aria-labelledby="demo-create-heading"
        >
          <h2 id="demo-create-heading" className={styles.sectionTitle}>
            {t("demoAdmin.createHeading")}
          </h2>

          {createUser.createError && (
            <div className={styles.errorAlert} role="alert">
              {createUser.createError}
            </div>
          )}

          <DemoCreateUserForm
            form={createUser}
            availableMailboxes={demoUsers.availableMailboxes}
          />
        </section>

        <section
          className={styles.sectionCard}
          aria-labelledby="demo-reset-heading"
        >
          <div className={styles.resetRow}>
            <div>
              <h2 id="demo-reset-heading" className={styles.sectionTitle}>
                {t("demoAdmin.resetHeading")}
              </h2>
              <p className={styles.resetDesc}>{t("demoAdmin.resetDesc")}</p>
            </div>
            <Button
              variant="danger"
              className={styles.dangerBtn}
              onClick={() => setResetOpen(true)}
            >
              {t("demoAdmin.resetButton")}
            </Button>
          </div>
        </section>
      </div>

      <DemoSignInDialog signIn={signIn} />

      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t("demoAdmin.resetConfirmTitle")}
        description={t("demoAdmin.resetConfirmText")}
        closeLabel={t("common.close")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setResetOpen(false)}
              disabled={resetting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              className={styles.dangerBtn}
              loading={resetting}
              onClick={() => void handleResetDemo()}
            >
              {t("demoAdmin.resetButton")}
            </Button>
          </>
        }
      />
    </main>
  );
}
