"use client";

// Settings: the list of keyboard shortcuts.
import "./strings";
import styles from "./settings-view.module.css";
import { SHORTCUTS_LIST } from "./sections";
import type { TranslateVars } from "../../lib/i18n";

export function ShortcutsSection({
  t,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
}) {
  return (
    <section
      id="settings-section-shortcuts"
      className={styles.sectionCard}
      aria-labelledby="heading-shortcuts"
    >
      <div className={styles.sectionHeader}>
        <h2 id="heading-shortcuts" className={styles.sectionTitle}>
          {t("settings.section.shortcuts")}
        </h2>
        <p className={styles.sectionDesc}>{t("settings.shortcuts.desc")}</p>
      </div>

      <dl className={styles.shortcutList}>
        {SHORTCUTS_LIST.map((item) => (
          <div key={item.labelKey} className={styles.shortcutRow}>
            <dt className={styles.shortcutDesc}>{t(item.labelKey)}</dt>
            <dd className={styles.shortcutKeys}>
              {item.keys.map((k, idx) => (
                <span key={k} className={styles.kbdGroup}>
                  {idx > 0 && <span className={styles.kbdSep}>+</span>}
                  <kbd>{k}</kbd>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
