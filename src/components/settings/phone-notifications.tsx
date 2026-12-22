"use client";

// Settings > Account: turn phone notifications (Web Push) on or off for this device.
// Rendered in live mode only. Nothing runs before the user clicks: no prompt, no request.
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/providers/app-provider";
import "./strings";
import styles from "./settings-styles";
import {
  disablePushNotifications,
  enablePushNotifications,
  readPushState,
  type PushEnv,
  type PushState,
} from "../../lib/phone-notifications";

const TONE = {
  on: "success",
  off: "neutral",
  denied: "danger",
  unsupported: "neutral",
  install: "warning",
} as const;

// The live module (and its database client) is loaded here, never for the demo.
async function liveEnv(): Promise<PushEnv> {
  const live = await import("../../lib/backend/live/index.ts");
  return live.phoneNotificationEnv();
}

export function PhoneNotifications({ userId }: { userId: string }) {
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
    setState(null);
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

  if (!state) return null;

  const help =
    state === "install"
      ? "settings.phone.installHelp"
      : state === "denied"
        ? "settings.phone.deniedHelp"
        : state === "unsupported"
          ? "settings.phone.unsupportedHelp"
          : null;
  const stateKey = `settings.phone.state${state[0]!.toUpperCase()}${state.slice(1)}`;

  return (
    <div className={styles.phoneNotifications}>
      <h3 className={styles.subHeading}>{t("settings.phone.heading")}</h3>
      <p className={styles.sectionDesc}>{t("settings.phone.desc")}</p>
      <div className={styles.phoneStatus} role="status">
        <Badge tone={TONE[state]}>{t(stateKey)}</Badge>
      </div>
      {help && <p className={styles.sectionDesc}>{t(help)}</p>}
      {failed && (
        <div className={styles.inlineError} role="alert">
          {failed}
        </div>
      )}
      {state === "off" && (
        <Button variant="primary" loading={busy} onClick={enable}>
          {t(failed ? "settings.phone.retry" : "settings.phone.enable")}
        </Button>
      )}
      {state === "on" && (
        <Button variant="secondary" loading={busy} onClick={() => void disable()}>
          {t(failed ? "settings.phone.retry" : "settings.phone.disable")}
        </Button>
      )}
    </div>
  );
}
