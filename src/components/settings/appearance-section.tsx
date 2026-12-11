"use client";

// Settings: theme, language and layout.
import { Select } from "@/components/ui";
import "./strings";
import styles from "./settings-view.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Settings } from "../../lib/backend/types";

export function AppearanceSection({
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
      id="settings-section-appearance"
      className={styles.sectionCard}
      aria-labelledby="heading-appearance"
    >
      <div className={styles.sectionHeader}>
        <h2 id="heading-appearance" className={styles.sectionTitle}>
          {t("settings.section.appearance")}
        </h2>
        <p className={styles.sectionDesc}>{t("settings.appearance.desc")}</p>
      </div>

      <div className={styles.fieldsGrid}>
        <Select
          label={t("settings.appearance.theme")}
          value={settings.theme}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "system" || val === "light" || val === "dark") {
              void handleImmediateSetting({ theme: val });
            }
          }}
          options={[
            { value: "system", label: t("settings.appearance.themeSystem") },
            { value: "light", label: t("settings.appearance.themeLight") },
            { value: "dark", label: t("settings.appearance.themeDark") },
          ]}
        />

        <Select
          label={t("settings.appearance.density")}
          value={settings.density}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "comfortable" || val === "compact") {
              void handleImmediateSetting({ density: val });
            }
          }}
          options={[
            {
              value: "comfortable",
              label: t("settings.appearance.densityComfortable"),
            },
            {
              value: "compact",
              label: t("settings.appearance.densityCompact"),
            },
          ]}
        />

        <Select
          label={t("settings.appearance.readingPane")}
          value={settings.readingPane}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "right" || val === "bottom" || val === "off") {
              void handleImmediateSetting({ readingPane: val });
            }
          }}
          options={[
            {
              value: "right",
              label: t("settings.appearance.readingPaneRight"),
            },
            {
              value: "bottom",
              label: t("settings.appearance.readingPaneBottom"),
            },
            { value: "off", label: t("settings.appearance.readingPaneOff") },
          ]}
        />

        <Select
          label={t("settings.appearance.language")}
          value={settings.language}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "de" || val === "en") {
              void handleImmediateSetting({ language: val });
            }
          }}
          options={[
            { value: "de", label: t("settings.appearance.langDe") },
            { value: "en", label: t("settings.appearance.langEn") },
          ]}
        />
      </div>
    </section>
  );
}
