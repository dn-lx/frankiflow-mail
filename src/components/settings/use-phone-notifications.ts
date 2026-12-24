"use client";

// Phone notification state of this device, with the actions to switch it on or off.
// Shared by Settings > Account and the inbox banner. Live mode only. Nothing runs
// before the user clicks: no prompt, no request.
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/providers/app-provider";
import "./strings";
import {
  disablePushNotifications,
  enablePushNotifications,
  readPushState,
  type PushEnv,
  type PushState,
} from "../../lib/phone-notifications";

// The live module (and its database client) is loaded here, never for the demo.
async function liveEnv(): Promise<PushEnv> {
  const live = await import("../../lib/backend/live/index.ts");
  return live.phoneNotificationEnv();
}

export function usePhoneNotifications(userId: string) {
  const { t, lang } = useApp();
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const envRef = useRef<PushEnv | null>(null);

  // Read the current state only. This never asks for permission.
  useEffect(() => {
    let cancelled = false;
    envRef.current = null;
    void (async () => {
      try {
        const env = await liveEnv();
        if (cancelled) return;
        envRef.current = env;
        const next = await readPushState(envRef.current, userId);
        if (!cancelled) setState(next);
      } catch {
        if (!cancelled) setState(envRef.current ? "off" : "unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const message = useCallback(
    (error: unknown) =>
      t(
        error instanceof Error && error.message === "push:sw-unavailable"
          ? "settings.phone.errorSw"
          : "settings.phone.error",
      ),
    [t],
  );

  const enable = () => {
    // requestPermission is called inside enablePushNotifications before any await,
    // so it runs directly from this click.
    const env = envRef.current;
    if (!env || busy) return;
    setBusy(true);
    setFailed(null);
    enablePushNotifications(env, lang)
      .then((next) => {
        setState(next);
        if (next === "on")
          toast({ message: t("settings.phone.enabledToast"), tone: "success" });
      })
      .catch((error: unknown) => setFailed(message(error)))
      .finally(() => setBusy(false));
  };

  const disable = async () => {
    const env = envRef.current;
    if (!env || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      setState(await disablePushNotifications(env));
      toast({ message: t("settings.phone.disabledToast"), tone: "info" });
    } catch (error) {
      setFailed(message(error));
    } finally {
      setBusy(false);
    }
  };

  return { state, busy, failed, enable, disable };
}
