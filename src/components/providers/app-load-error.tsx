"use client";

// The screen shown when the backend or session cannot be loaded, with retry and (in
// the demo) a data reset. Used by AppProvider.

import { useState } from "react";
import { currentMode } from "@/lib/backend";
import {
  SESSION_KEY as DEMO_SESSION_KEY,
  STATE_KEY as DEMO_STATE_KEY,
} from "@/lib/backend/demo/store";
import type { TranslateVars } from "@/lib/i18n";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import styles from "./app-provider.module.css";

/** Removes the demo backend's stored data and session, then reloads (load-error recovery). */
function resetDemoData(): void {
  try {
    window.localStorage.removeItem(DEMO_STATE_KEY);
    window.localStorage.removeItem(DEMO_SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
  window.location.reload();
}

interface AppLoadErrorProps {
  t: (key: string, vars?: TranslateVars) => string;
  online: boolean;
  onRetry: () => Promise<void>;
}

export function AppLoadError({ t, online, onRetry }: AppLoadErrorProps) {
  const [retrying, setRetrying] = useState(false);
  // No backend was loaded, so ask the URL / stored mode directly.
  const demo = currentMode() === "demo";
  return (
    <main className={styles.center}>
      <div className={styles.errorCard} role="alert">
        <span className={styles.errorIcon}>
          <Icon name="alert" size={24} />
        </span>
        <h1 className={styles.errorTitle}>{t("app.loadError.title")}</h1>
        <p className={styles.errorText}>
          {t(online ? "app.loadError.text" : "common.offline")}
        </p>
        <div className={styles.errorActions}>
          <Button
            variant="primary"
            icon="refresh"
            loading={retrying}
            onClick={async () => {
              setRetrying(true);
              await onRetry();
              setRetrying(false);
            }}
          >
            {t("common.retry")}
          </Button>
          {demo && (
            <Button variant="secondary" onClick={resetDemoData}>
              {t("app.resetDemo")}
            </Button>
          )}
        </div>
        {demo && <p className={styles.errorHint}>{t("app.resetDemoHint")}</p>}
      </div>
    </main>
  );
}
