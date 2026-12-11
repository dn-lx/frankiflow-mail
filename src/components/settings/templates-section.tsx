"use client";

// Settings: reusable mail templates.
import { Button, EmptyState, Skeleton, TextField } from "@/components/ui";
import { RichEditor } from "./rich-editor";
import "./strings";
import styles from "./settings-view.module.css";
import { stripHtmlPreview } from "./sections";
import type { TranslateVars } from "../../lib/i18n";
import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { Template } from "../../lib/backend/types";

export function TemplatesSection({
  t,
  editingTemplateId,
  handleStartNewTemplate,
  handleSaveTemplate,
  tplError,
  tplName,
  setTplName,
  setTplDirty,
  setTplError,
  savingTemplate,
  tplSubject,
  setTplSubject,
  tplHtml,
  setTplHtml,
  handleCancelTemplateForm,
  loadingData,
  templates,
  handleStartEditTemplate,
  setDeleteTarget,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  editingTemplateId: string | null;
  handleStartNewTemplate: () => void;
  handleSaveTemplate: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  tplError: string | null;
  tplName: string;
  setTplName: Dispatch<SetStateAction<string>>;
  setTplDirty: Dispatch<SetStateAction<boolean>>;
  setTplError: Dispatch<SetStateAction<string | null>>;
  savingTemplate: boolean;
  tplSubject: string;
  setTplSubject: Dispatch<SetStateAction<string>>;
  tplHtml: string;
  setTplHtml: Dispatch<SetStateAction<string>>;
  handleCancelTemplateForm: () => void;
  loadingData: boolean;
  templates: Template[];
  handleStartEditTemplate: (tpl: Template) => void;
  setDeleteTarget: Dispatch<SetStateAction<Template | null>>;
}) {
  return (
    <section
      id="settings-section-templates"
      className={styles.sectionCard}
      aria-labelledby="heading-templates"
    >
      <div className={styles.sectionHeaderRow}>
        <div>
          <h2 id="heading-templates" className={styles.sectionTitle}>
            {t("settings.section.templates")}
          </h2>
          <p className={styles.sectionDesc}>{t("settings.templates.desc")}</p>
        </div>
        {editingTemplateId === null && (
          <Button
            variant="secondary"
            icon="plus"
            onClick={handleStartNewTemplate}
          >
            {t("settings.templates.newBtn")}
          </Button>
        )}
      </div>

      {editingTemplateId !== null && (
        <form
          className={styles.templateForm}
          onSubmit={handleSaveTemplate}
          noValidate
        >
          <h3 className={styles.subHeading}>
            {t(
              editingTemplateId === "new"
                ? "settings.templates.formCreateTitle"
                : "settings.templates.formEditTitle",
            )}
          </h3>

          {tplError && (
            <div className={styles.inlineError} role="alert">
              {tplError}
            </div>
          )}

          <div className={styles.fieldsGrid}>
            <TextField
              label={t("settings.templates.nameLabel")}
              placeholder={t("settings.templates.namePlaceholder")}
              value={tplName}
              onChange={(e) => {
                setTplName(e.target.value);
                setTplDirty(true);
                if (tplError) setTplError(null);
              }}
              required
              disabled={savingTemplate}
            />
            <TextField
              label={t("settings.templates.subjectLabel")}
              placeholder={t("settings.templates.subjectPlaceholder")}
              value={tplSubject}
              onChange={(e) => {
                setTplSubject(e.target.value);
                setTplDirty(true);
              }}
              disabled={savingTemplate}
            />
          </div>

          <RichEditor
            label={t("settings.templates.bodyLabel")}
            contextKey={`tpl-${editingTemplateId}`}
            value={tplHtml}
            onChange={(html) => {
              setTplHtml(html);
              setTplDirty(true);
            }}
            disabled={savingTemplate}
          />

          <div className={styles.actionRow}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancelTemplateForm}
              disabled={savingTemplate}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={savingTemplate}>
              {t("settings.templates.saveBtn")}
            </Button>
          </div>
        </form>
      )}

      {loadingData ? (
        <div className={styles.skeletonBlock} aria-busy="true">
          <Skeleton height={64} />
          <Skeleton height={64} />
        </div>
      ) : templates.length === 0 ? (
        editingTemplateId === null && (
          <EmptyState
            icon="file"
            title={t("settings.templates.emptyTitle")}
            text={t("settings.templates.emptyText")}
            headingLevel={3}
            action={
              <Button
                variant="primary"
                icon="plus"
                onClick={handleStartNewTemplate}
              >
                {t("settings.templates.newBtn")}
              </Button>
            }
          />
        )
      ) : (
        <ul className={styles.templateList} role="list">
          {templates.map((tpl) => (
            <li key={tpl.id} className={styles.templateItem}>
              <div className={styles.templateInfo}>
                <span className={styles.templateName}>{tpl.name}</span>
                {tpl.subject && (
                  <span className={styles.templateSubject}>{tpl.subject}</span>
                )}
                <p className={styles.templatePreview}>
                  {stripHtmlPreview(tpl.html)}
                </p>
              </div>
              <div className={styles.templateActions}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="edit"
                  disabled={editingTemplateId !== null}
                  onClick={() => handleStartEditTemplate(tpl)}
                >
                  {t("settings.templates.editBtn")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  onClick={() => setDeleteTarget(tpl)}
                >
                  {t("settings.templates.deleteBtn")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
