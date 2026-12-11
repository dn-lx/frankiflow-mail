// Changing the password and signing out.
import { type FormEvent } from "react";
import { describeError } from "@/lib/i18n";
import "./strings";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars, Lang } from "../../lib/i18n";
import type { Mode } from "../../lib/backend";
import type { MailBackend, UserSession } from "../../lib/backend/types";
import type { ToastApi } from "../ui/toast";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

export function useAccountActions({
  setPasswordError,
  newPassword,
  minPasswordLength,
  t,
  mode,
  repeatPassword,
  setSavingPassword,
  backend,
  lang,
  toast,
  setNewPassword,
  setRepeatPassword,
  setSigningOut,
  refreshSession,
  router,
  hasUnsavedChanges,
  setPendingExit,
  setLeaveDialogOpen,
}: {
  setPasswordError: Dispatch<SetStateAction<string | null>>;
  newPassword: string;
  minPasswordLength: number;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  mode: Mode;
  repeatPassword: string;
  setSavingPassword: Dispatch<SetStateAction<boolean>>;
  backend: MailBackend;
  lang: Lang;
  toast: ToastApi;
  setNewPassword: Dispatch<SetStateAction<string>>;
  setRepeatPassword: Dispatch<SetStateAction<string>>;
  setSigningOut: Dispatch<SetStateAction<boolean>>;
  refreshSession: () => Promise<UserSession | null>;
  router: AppRouterInstance;
  hasUnsavedChanges: boolean;
  setPendingExit: Dispatch<
    SetStateAction<
      | { type: "href"; href: string }
      | { type: "signout" }
      | { type: "back" }
      | null
    >
  >;
  setLeaveDialogOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < minPasswordLength) {
      setPasswordError(
        t(
          mode === "live"
            ? "settings.account.passwordTooShortLive"
            : "settings.account.passwordTooShort",
        ),
      );
      return;
    }
    if (newPassword !== repeatPassword) {
      setPasswordError(t("settings.account.passwordMismatch"));
      return;
    }
    setSavingPassword(true);
    try {
      const res = await backend.changePassword(newPassword);
      if (!res.ok) {
        const msg = res.error
          ? describeError(lang, res.error)
          : t("settings.account.passwordErrorGeneric");
        setPasswordError(msg);
        toast({ message: msg, tone: "error" });
        return;
      }
      setNewPassword("");
      setRepeatPassword("");
      toast({
        message: t("settings.account.passwordSavedToast"),
        tone: "success",
      });
    } catch (err: unknown) {
      const msg = describeError(lang, err);
      setPasswordError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setSavingPassword(false);
    }
  };

  const performSignOut = async () => {
    setSigningOut(true);
    try {
      await backend.signOut();
      await refreshSession();
      toast({ message: t("settings.account.signedOutToast"), tone: "info" });
      router.replace("/login/");
    } catch {
      toast({ message: t("common.error"), tone: "error" });
    } finally {
      setSigningOut(false);
    }
  };

  const handleSignOutClick = () => {
    if (hasUnsavedChanges) {
      setPendingExit({ type: "signout" });
      setLeaveDialogOpen(true);
      return;
    }
    void performSignOut();
  };

  return {
    handleSignOutClick,
    handleChangePassword,
    performSignOut,
  };
}
