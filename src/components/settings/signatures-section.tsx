"use client";

// Settings: one signature per mailbox.
import { Button, EmptyState, Select, Skeleton, Switch } from "@/components/ui";
import { RichEditor } from "./rich-editor";
import "./strings";
import styles from "./settings-view.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Mailbox } from "../../lib/backend/types";
import type { Dispatch, SetStateAction } from "react";
import type { SignatureDraft } from "./sections";

export function SignaturesSection({
  t,
  loadingData,
  mailboxes,
  selectedMailboxId,
  setSelectedMailboxId,
  activeSigDraft,
  updateActiveSignature,
  savingSignature,
  handleSaveSignature,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  loadingData: boolean;
  mailboxes: Mailbox[];
  selectedMailboxId: string;
  setSelectedMailboxId: Dispatch<SetStateAction<string>>;
  activeSigDraft: SignatureDraft | undefined;
  updateActiveSignature: (
    patch: Partial<Pick<SignatureDraft, "html" | "isDefault">>,
  ) => void;
  savingSignature: boolean;
  handleSaveSignature: () => Promise<void>;
}) {
  return (
    <section
      id="settings-section-signatures"
      className={styles.sectionCard}
      aria-labelledby="heading-signatures"
    >
      <div className={styles.sectionHeader}>
        <h2 id="heading-signatures" className={styles.sectionTitle}>
          {t("settings.section.signatures")}
        </h2>
        <p className={styles.sectionDesc}>{t("settings.signatures.desc")}</p>
      </div>

      {loadingData ? (
        <div className={styles.skeletonBlock} aria-busy="true">
          <Skeleton height={38} />
          <Skeleton height={130} />
        </div>
      ) : mailboxes.length === 0 ? (
        <EmptyState
          icon="inbox"
          title={t("settings.signatures.emptyTitle")}
          text={t("settings.signatures.emptyText")}
          headingLevel={3}
        />
      ) : (
        <div className={styles.stackFields}>
          <Select
            label={t("settings.signatures.mailboxLabel")}
            value={selectedMailboxId}
            onChange={(e) => setSelectedMailboxId(e.target.value)}
            options={mailboxes.map((mb) => ({
              value: mb.id,
              label: `${mb.displayName} <${mb.address}>`,
            }))}
          />

          {activeSigDraft && (
            <>
              <RichEditor
                label={t("settings.signatures.editorLabel")}
                contextKey={`sig-${activeSigDraft.mailboxId}`}
                value={activeSigDraft.html}
                onChange={(html) => updateActiveSignature({ html })}
                disabled={savingSignature}
              />

              <Switch
                label={t("settings.signatures.defaultToggle")}
                description={t("settings.signatures.defaultToggleDesc")}
                checked={activeSigDraft.isDefault}
                onChange={(checked) =>
                  updateActiveSignature({ isDefault: checked })
                }
                disabled={savingSignature}
              />

              <div className={styles.actionRow}>
                <Button
                  type="button"
                  variant="primary"
                  loading={savingSignature}
                  onClick={() => void handleSaveSignature()}
                >
                  {t("settings.signatures.saveBtn")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
