"use client";

// Asks before leaving the settings screen with unsaved changes.
import { Button, Dialog } from "@/components/ui";
import "./strings";
import styles from "./settings-view.module.css";
import type { Dispatch, SetStateAction, RefObject } from "react";
import type { TranslateVars } from "../../lib/i18n";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

export function LeaveDialog({
  leaveDialogOpen,
  setLeaveDialogOpen,
  setPendingExit,
  t,
  pendingExit,
  performSignOut,
  leavingRef,
  backFallbackTimer,
  router,
}: {
  leaveDialogOpen: boolean;
  setLeaveDialogOpen: Dispatch<SetStateAction<boolean>>;
  setPendingExit: Dispatch<
    SetStateAction<
      | { type: "href"; href: string }
      | { type: "signout" }
      | { type: "back" }
      | null
    >
  >;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  pendingExit:
    | { type: "href"; href: string }
    | { type: "signout" }
    | { type: "back" }
    | null;
  performSignOut: () => Promise<void>;
  leavingRef: RefObject<boolean>;
  backFallbackTimer: RefObject<number | undefined>;
  router: AppRouterInstance;
}) {
  return (
    <Dialog
      open={leaveDialogOpen}
      onClose={() => {
        setLeaveDialogOpen(false);
        setPendingExit(null);
      }}
      title={t("settings.leaveConfirmTitle")}
      description={t("settings.leaveConfirmText")}
      closeLabel={t("common.close")}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setLeaveDialogOpen(false);
              setPendingExit(null);
            }}
          >
            {t("settings.stay")}
          </Button>
          <Button
            variant="danger"
            className={styles.dangerBtn}
            onClick={() => {
              const exit = pendingExit;
              setLeaveDialogOpen(false);
              setPendingExit(null);
              if (exit?.type === "signout") {
                void performSignOut();
              } else if (exit?.type === "back") {
                // Past the guard entry and this page. If there is no earlier entry, go to the mailbox.
                leavingRef.current = true;
                window.history.go(-2);
                backFallbackTimer.current = window.setTimeout(
                  () => router.push("/mail/"),
                  500,
                );
              } else {
                router.push(exit?.href ?? "/mail/");
              }
            }}
          >
            {t("settings.leaveDiscard")}
          </Button>
        </>
      }
    />
  );
}
