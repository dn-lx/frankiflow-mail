"use client";

// Settings > Account: turn phone notifications (Web Push) on or off for this device.
// Rendered in live mode only. Nothing runs before the user clicks: no prompt, no request.
import { Badge, Button } from "@/components/ui";
import { useApp } from "@/components/providers/app-provider";
import "./strings";
import styles from "./settings-styles";
import { usePhoneNotifications } from "./use-phone-notifications";

const TONE = {
  on: "success",
  off: "neutral",
  denied: "danger",
  unsupported: "neutral",
  install: "warning",
} as const;

export function PhoneNotifications({ userId }: { userId: string }) {
  const { t } = useApp();
  const { state, busy, failed, enable, disable } = usePhoneNotifications(userId);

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
