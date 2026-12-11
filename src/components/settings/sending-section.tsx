"use client";

// Settings: how mail is sent.
import { Select } from "@/components/ui";
import "./strings";
import styles from "./settings-view.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Settings } from "../../lib/backend/types";

export function SendingSection({
  t,
  settings,
  handleImmediateSetting,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  settings: Settings;
  handleImmediateSetting: (patch: Partial<Settings>) => Promise<void>;
}) {
  return (
    <section
      id="settings-section-sending"
      className={styles.sectionCard}
      aria-labelledby="heading-sending"
    >
      <div className={styles.sectionHeader}>
        <h2 id="heading-sending" className={styles.sectionTitle}>
          {t("settings.section.sending")}
        </h2>
      </div>

      <Select
        label={t("settings.sending.undoSend")}
        hint={t("settings.sending.undoSendHint")}
        value={String(settings.undoSendSeconds)}
        onChange={(e) => {
          const num = Number(e.target.value);
          if (num === 0 || num === 5 || num === 10) {
            void handleImmediateSetting({ undoSendSeconds: num });
          }
        }}
        options={[
          { value: "0", label: t("settings.sending.undo0") },
          { value: "5", label: t("settings.sending.undo5") },
          { value: "10", label: t("settings.sending.undo10") },
        ]}
      />
    </section>
  );
}
