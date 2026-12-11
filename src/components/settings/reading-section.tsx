"use client";

// Settings: how mail is read.
import { Select, Switch } from "@/components/ui";
import "./strings";
import styles from "./settings-view.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Settings } from "../../lib/backend/types";

export function ReadingSection({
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
      id="settings-section-reading"
      className={styles.sectionCard}
      aria-labelledby="heading-reading"
    >
      <div className={styles.sectionHeader}>
        <h2 id="heading-reading" className={styles.sectionTitle}>
          {t("settings.section.reading")}
        </h2>
      </div>

      <div className={styles.stackFields}>
        <Switch
          label={t("settings.reading.conversationView")}
          description={t("settings.reading.conversationViewDesc")}
          checked={settings.conversationView}
          onChange={(checked) =>
            void handleImmediateSetting({ conversationView: checked })
          }
        />

        <Select
          label={t("settings.reading.remoteImages")}
          value={settings.loadRemoteImages}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "ask" || val === "always") {
              void handleImmediateSetting({ loadRemoteImages: val });
            }
          }}
          options={[
            { value: "ask", label: t("settings.reading.remoteImagesAsk") },
            {
              value: "always",
              label: t("settings.reading.remoteImagesAlways"),
            },
          ]}
        />
      </div>
    </section>
  );
}
