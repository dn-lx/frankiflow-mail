// AI writing and translation inside the composer.
import { useRef } from "react";
import type { AiDraft } from "@/lib/backend/types";
import { AI_LANGUAGES, textToHtml as aiTextToHtml } from "@/lib/ai";
import { describeError } from "@/lib/i18n";
import { type MenuItem } from "../ui/menu";
import {
  AI_TRANSLATE_MAX,
  appendOwn,
  canApplyTranslation,
  nextSubject,
  prepareHtmlTranslation,
  replaceOwn,
  restoreHtmlTranslation,
  splitBody,
  translationIsLossy,
} from "./ai-core.ts";
import { cleanHtml, htmlToText } from "./html";
import { type RichEditorHandle } from "./rich-editor";
import type { ComposeAttachment, Recipient } from "./types";
import type { RefObject, Dispatch, SetStateAction } from "react";
import type { ToastApi } from "../ui/toast";
import type { TranslateVars, Lang } from "../../lib/i18n";
import type { MailBackend } from "../../lib/backend/types";

export function useComposerAi({
  editor,
  lastHtml,
  stateRef,
  changeSubject,
  markChanged,
  toast,
  t,
  closedRef,
  setAiOpen,
  aiTrigger,
  lang,
  translating,
  setTranslateConflict,
  setTranslateConfirm,
  setTranslating,
  backend,
}: {
  editor: RefObject<RichEditorHandle | null>;
  lastHtml: RefObject<string>;
  stateRef: RefObject<{
    mailboxId: string;
    to: Recipient[];
    cc: Recipient[];
    bcc: Recipient[];
    showCc: boolean;
    showBcc: boolean;
    subject: string;
    attachments: ComposeAttachment[];
  }>;
  changeSubject: (next: string) => void;
  markChanged: () => void;
  toast: ToastApi;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  closedRef: RefObject<boolean>;
  setAiOpen: Dispatch<SetStateAction<boolean>>;
  aiTrigger: RefObject<HTMLButtonElement | null>;
  lang: Lang;
  translating: boolean;
  setTranslateConflict: Dispatch<SetStateAction<string | null>>;
  setTranslateConfirm: Dispatch<SetStateAction<string | null>>;
  setTranslating: Dispatch<SetStateAction<boolean>>;
  backend: MailBackend;
}) {
  /* ----- AI: write and translate ----- */

  const currentHtml = () => editor.current?.getHtml() ?? lastHtml.current;

  /** Puts new body HTML (and maybe a subject) into the composer and offers Undo. */
  const applyBody = (
    nextHtml: string,
    subjectValue: string,
    message: string,
  ) => {
    const ed = editor.current;
    if (!ed) return;
    const prevHtml = ed.getHtml();
    const prevSubject = stateRef.current.subject;
    ed.setHtml(nextHtml);
    lastHtml.current = ed.getHtml();
    if (subjectValue !== prevSubject) changeSubject(subjectValue);
    markChanged();
    toast({
      message,
      tone: "success",
      actionLabel: t("common.undo"),
      onAction: () => {
        if (closedRef.current || !editor.current) return;
        editor.current.setHtml(prevHtml);
        lastHtml.current = editor.current.getHtml();
        if (stateRef.current.subject !== prevSubject)
          changeSubject(prevSubject);
        markChanged();
      },
    });
  };

  const closeAi = (focus: "trigger" | "editor" = "trigger") => {
    setAiOpen(false);
    window.requestAnimationFrame(() => {
      if (focus === "editor") editor.current?.focusStart();
      else aiTrigger.current?.focus();
    });
  };

  const applyAiDraft = (
    draft: AiDraft,
    useSubject: boolean,
    how: "insert" | "replace",
  ) => {
    const html = aiTextToHtml(draft.text);
    const body =
      how === "insert"
        ? appendOwn(currentHtml(), html, window)
        : replaceOwn(currentHtml(), html, window);
    const subjectValue = nextSubject(
      stateRef.current.subject,
      draft.subject,
      useSubject,
    );
    applyBody(
      body,
      subjectValue,
      t(how === "insert" ? "composer.ai.inserted" : "composer.ai.replaced"),
    );
    closeAi("editor");
  };

  const languageName = (code: string) => {
    const l = AI_LANGUAGES.find((x) => x.code === code);
    return l ? (lang === "de" ? l.de : l.en) : code;
  };

  /**
   * Translates the user's own text (without signature and quote) and replaces it. Formatted text
   * is translated as HTML, so formatting, links and images stay; only when that HTML is too long
   * is it sent as plain text, after asking (`confirmed`). Edits made while the request runs win:
   * the result is applied only if the own text is still what was sent.
   */
  const translateDraft = async (code: string, confirmed = false) => {
    if (translating || !editor.current) return;
    const own = splitBody(currentHtml(), window).own;
    const text = htmlToText(own).trim();
    setTranslateConflict(null);
    if (!text) {
      setTranslateConfirm(null);
      toast({ message: t("composer.translate.empty") });
      return;
    }
    if (text.length > AI_TRANSLATE_MAX) {
      setTranslateConfirm(null);
      toast({
        message: describeError(lang, new Error("ai:invalid")),
        tone: "error",
      });
      return;
    }
    const lossy = translationIsLossy(own, window);
    const prepared = lossy ? prepareHtmlTranslation(own, window) : null;
    const asHtml =
      prepared !== null && prepared.html.length <= AI_TRANSLATE_MAX;
    if (!confirmed && lossy && !asHtml) {
      setTranslateConfirm(code);
      return;
    }
    setTranslateConfirm(null);
    setTranslating(true);
    try {
      const result = asHtml
        ? await backend.aiTranslate({
            text: prepared.html,
            targetLanguage: code,
            format: "html",
          })
        : await backend.aiTranslate({ text, targetLanguage: code });
      if (closedRef.current || !editor.current) return;
      if (!canApplyTranslation(own, currentHtml(), window)) {
        // The user kept typing: keep their text and offer to translate the current version.
        setTranslateConflict(code);
        return;
      }
      // The translated HTML is model output: sanitize it before it reaches the editor.
      const translatedOwn = asHtml
        ? restoreHtmlTranslation(cleanHtml(result.text), prepared, window)
        : aiTextToHtml(result.text);
      applyBody(
        replaceOwn(currentHtml(), translatedOwn, window),
        stateRef.current.subject,
        t("composer.translate.done", { language: languageName(code) }),
      );
    } catch (err) {
      if (closedRef.current) return;
      toast({
        message: describeError(lang, err),
        tone: "error",
        actionLabel: t("common.retry"),
        onAction: () => void translateDraftRef.current(code, true),
      });
    } finally {
      setTranslating(false);
    }
  };
  const translateDraftRef = useRef(translateDraft);
  translateDraftRef.current = translateDraft;

  const translateItems: MenuItem[] = AI_LANGUAGES.map((l) => ({
    id: `translate-${l.code}`,
    label: lang === "de" ? l.de : l.en,
    onSelect: () => void translateDraft(l.code),
  }));

  return {
    currentHtml,
    applyAiDraft,
    closeAi,
    languageName,
    translateDraft,
    translateItems,
  };
}
