"use client";

// Inbox banner that offers to turn on notifications for this device. Shown in live mode
// until they are on or the user closes it (remembered per user on this device).
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { usePhoneNotifications } from "@/components/settings/use-phone-notifications";
import { Button, Icon, IconButton } from "@/components/ui";
import {
  bannerKind,
  dismissBanner,
  isBannerDismissed,
} from "../../lib/notification-banner";
import styles from "./notification-banner.module.css";
import "./strings";

const TEXT = {
  enable: "list.notify.text",
  install: "settings.phone.installHelp",
  denied: "settings.phone.deniedHelp",
} as const;

function deviceStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function NotificationBanner({ userId }: { userId: string }) {
  const { t } = useApp();
  const { state, busy, failed, enable } = usePhoneNotifications(userId);
  const [dismissed, setDismissed] = useState(() =>
    isBannerDismissed(deviceStorage(), userId),
  );
  const [tried, setTried] = useState(false);
  const kind = bannerKind(state, { dismissed, tried });
  const hadBanner = useRef(false);

  // The focused button disappears with the banner: hand the focus to the first conversation.
  useEffect(() => {
    if (hadBanner.current && !kind && document.activeElement === document.body)
      document.querySelector<HTMLElement>("[data-thread-link]")?.focus();
    hadBanner.current = !!kind;
  }, [kind]);

  if (!kind) return null;

  return (
    <section
      className={styles.banner}
      data-part="notify-banner"
      aria-label={t("list.notify.label")}
    >
      <span className={styles.icon} aria-hidden="true">
        <Icon name="bell" size={20} />
      </span>
      <div className={styles.body}>
        <p
          className={styles.text}
          role={kind === "denied" ? "status" : undefined}
        >
          {t(TEXT[kind])}
        </p>
        {failed && (
          <p className={styles.error} role="alert">
            {failed}
          </p>
        )}
        {kind === "enable" && (
          <Button
            size="sm"
            loading={busy}
            onClick={() => {
              setTried(true);
              enable();
            }}
          >
            {t(failed ? "settings.phone.retry" : "settings.phone.enable")}
          </Button>
        )}
      </div>
      <IconButton
        icon="x"
        className={styles.close}
        label={t("list.notify.dismiss")}
        onClick={() => {
          dismissBanner(deviceStorage(), userId);
          setDismissed(true);
        }}
      />
    </section>
  );
}
