"use client";

// The translate button row, and the translated text with its notes and errors.
// Used by MessageView.

import { useApp } from "@/components/providers/app-provider";
import { Badge, Button, Menu } from "@/components/ui";
import { AI_LANGUAGES } from "@/lib/ai";
import { PlainTextBody } from "./plain-text-body";
import type { MessageTranslationState } from "./use-message-translation";
import noticeStyles from "./message-notices.module.css";
import styles from "./message-translation.module.css";

interface TranslationProps {
  state: MessageTranslationState;
}

export function TranslateBar({ state }: TranslationProps) {
  const { lang, t } = useApp();
  const { targetLanguage, translating, translateMessage } = state;

  return (
    <div className={styles.translateBar}>
      <Button
        size="sm"
        variant="ghost"
        icon="translate"
        loading={translating}
        onClick={() => void translateMessage(targetLanguage)}
      >
        {t(translating ? "reader.translating" : "reader.translate")}
      </Button>
      <Menu
        label={t("reader.translateLanguage")}
        icon="chevron-down"
        size="sm"
        align="start"
        disabled={translating}
        items={AI_LANGUAGES.map((language) => ({
          id: language.code,
          label: language[lang],
          checked: language.code === targetLanguage,
          onSelect: () => void translateMessage(language.code),
        }))}
      />
    </div>
  );
}

export function TranslationResult({ state }: TranslationProps) {
  const { lang, t } = useApp();
  const {
    targetLanguage,
    translation,
    translationError,
    showTranslation,
    translationNote,
    translateMessage,
    toggleShowTranslation,
  } = state;
  const languageName = (code: string) =>
    AI_LANGUAGES.find((item) => item.code === code)?.[lang] ?? code;

  return (
    <>
      {translationError && (
        <div className={styles.translationError} role="alert">
          <span>{translationError}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void translateMessage(targetLanguage)}
          >
            {t("common.retry")}
          </Button>
        </div>
      )}
      {translation && (
        <div className={styles.translation}>
          <div className={styles.translationHeader}>
            <Badge tone="neutral">
              {t("reader.translated", {
                from: translation.detectedLanguage
                  ? languageName(translation.detectedLanguage)
                  : t("reader.unknownLanguage"),
                to: languageName(targetLanguage),
              })}
            </Badge>
            <button
              type="button"
              className={noticeStyles.privacyLink}
              onClick={toggleShowTranslation}
            >
              {t(
                showTranslation
                  ? "reader.showOriginal"
                  : "reader.showTranslation",
              )}
            </button>
          </div>
          {showTranslation && translationNote === "truncated" && (
            <p className={styles.translationNote}>
              {t("reader.translationTruncated")}
            </p>
          )}
          {showTranslation && <PlainTextBody text={translation.text} />}
        </div>
      )}
      {(translationNote === "empty" || translationNote === "same") && (
        <div className={noticeStyles.privacyCollapsedLine} role="status">
          <span>
            {translationNote === "same"
              ? t("reader.alreadyInLanguage", {
                  language: languageName(targetLanguage),
                })
              : t("reader.nothingToTranslate")}
          </span>
        </div>
      )}
    </>
  );
}
