// Closing the composer: save, close without saving, or discard.
import { ConfirmState } from "./composer-form-types";
import type { RefObject, Dispatch, SetStateAction } from "react";
import type { ToastApi } from "../ui/toast";
import type { TranslateVars } from "../../lib/i18n";
import type { MailBackend } from "../../lib/backend/types";

export function useCloseActions({
  closing,
  clearTimer,
  versionRef,
  savedVersion,
  inFlight,
  setClosing,
  runSaveRef,
  setConfirm,
  draftIdRef,
  toast,
  t,
  onOpenDraft,
  closedRef,
  setDirty,
  onClosed,
  key,
  setDiscarding,
  backend,
}: {
  closing: boolean;
  clearTimer: () => void;
  versionRef: RefObject<number>;
  savedVersion: RefObject<number>;
  inFlight: RefObject<Promise<boolean> | null>;
  setClosing: Dispatch<SetStateAction<boolean>>;
  runSaveRef: RefObject<() => Promise<boolean>>;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
  draftIdRef: RefObject<string | undefined>;
  toast: ToastApi;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  onOpenDraft: (id: string) => void;
  closedRef: RefObject<boolean>;
  setDirty: (dirty: boolean) => void;
  onClosed: (key: string) => void;
  key: string;
  setDiscarding: Dispatch<SetStateAction<boolean>>;
  backend: MailBackend;
}) {
  /* ----- close / discard ----- */

  const close = async () => {
    if (closing) return;
    clearTimer();
    if (versionRef.current !== savedVersion.current || inFlight.current) {
      setClosing(true);
      const ok = await runSaveRef.current();
      setClosing(false);
      if (!ok) {
        setConfirm({ kind: "closeUnsaved" });
        return;
      }
      const id = draftIdRef.current;
      toast({
        message: t("composer.draftSaved"),
        tone: "success",
        ...(id
          ? { actionLabel: t("composer.open"), onAction: () => onOpenDraft(id) }
          : {}),
      });
    }
    closedRef.current = true;
    setDirty(false);
    onClosed(key);
  };

  const closeWithoutSaving = () => {
    setConfirm(null);
    closedRef.current = true;
    clearTimer();
    setDirty(false);
    onClosed(key);
  };

  const discard = async () => {
    setDiscarding(true);
    clearTimer();
    closedRef.current = true;
    if (inFlight.current) await inFlight.current;
    const id = draftIdRef.current;
    if (id) {
      try {
        await backend.deleteDraft(id);
      } catch {
        closedRef.current = false;
        setDiscarding(false);
        setConfirm(null);
        toast({ message: t("composer.discardFailed"), tone: "error" });
        return;
      }
    }
    setDiscarding(false);
    setConfirm(null);
    setDirty(false);
    onClosed(key);
    toast({ message: t("composer.discarded") });
  };

  return {
    close,
    discard,
    closeWithoutSaving,
  };
}
