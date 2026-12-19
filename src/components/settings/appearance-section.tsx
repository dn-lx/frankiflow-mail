"use client";

// Settings: theme, language and layout.
import { Select } from "@/components/ui";
import { UI_STYLES } from "@/lib/ui-style";
import "./strings";
import pickerStyles from "./style-picker.module.css";
import styles from "./settings-styles";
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

      <fieldset className={pickerStyles.picker}>
        <legend className={pickerStyles.legend}>
          {t("settings.appearance.style")}
        </legend>
        <p className={pickerStyles.hint}>{t("settings.appearance.styleHint")}</p>
        <div className={pickerStyles.options}>
          {UI_STYLES.map((style) => {
            const name = style[0]!.toUpperCase() + style.slice(1);
            return (
              <label key={style} className={pickerStyles.option}>
                <input
                  type="radio"
                  name="ui-style"
                  value={style}
                  className={pickerStyles.radio}
                  checked={settings.style === style}
                  onChange={() => void handleImmediateSetting({ style })}
                />
                <span className={pickerStyles.preview} data-preview={style} aria-hidden="true">
                  <span className={pickerStyles.pvNav} />
                  <span className={pickerStyles.pvList} />
                  <span className={pickerStyles.pvRead} />
                </span>
                <span className={pickerStyles.optionName}>
                  {t(`settings.appearance.style${name}`)}
                </span>
                <span className={pickerStyles.optionText}>
                  {t(`settings.appearance.style${name}Text`)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className={styles.fieldsGrid}>
        <Select
          label={t("settings.appearance.theme")}
          value={settings.style === "evening" ? "dark" : settings.theme}
          disabled={settings.style === "evening"}
          hint={
            settings.style === "evening"
              ? t("settings.appearance.themeEveningNote")
              : undefined
          }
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
