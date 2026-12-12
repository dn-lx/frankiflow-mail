"use client";

// State of the machine translation of one message, including its cache.
// Used by MessageView; the result is drawn by message-translation.tsx.

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import type { AiTranslation, Message } from "@/lib/backend/types";
import { describeError } from "@/lib/i18n";
import { sanitizeEmailHtml } from "@/lib/mail/sanitize";
import { isSameLanguage, prepareTranslationText } from "./reader-logic";

export type TranslationNote = "empty" | "truncated" | "same";

export interface MessageTranslationState {
  targetLanguage: string;
  translation: AiTranslation | null;
  translationError: string | null;
  translating: boolean;
  showTranslation: boolean;
  translationNote: TranslationNote | null;
  translateMessage: (target: string) => Promise<void>;
  toggleShowTranslation: () => void;
}

const translationCache = new Map<string, AiTranslation>();

/** The text to translate; HTML-only mails are turned into plain text with line breaks. */
function extractMessageText(message: Message): string {
  const text = message.textBody.trim();
  if (text || !message.htmlBody.trim()) return text;
  const doc = new DOMParser().parseFromString(
    sanitizeEmailHtml(message.htmlBody, { allowRemoteImages: false }).html,
    "text/html",
  );
  doc.querySelectorAll("style").forEach((el) => el.remove());
  doc.querySelectorAll("br").forEach((el) => el.replaceWith("\n"));
  doc
    .querySelectorAll("p, div, li, blockquote, h1, h2, h3, h4, h5, h6")
    .forEach((el) => el.append("\n"));
  return doc.body.textContent ?? "";
}

export function useMessageTranslation(
  message: Message,
): MessageTranslationState {
  const { backend, lang } = useApp();
  const [targetLanguage, setTargetLanguage] = useState<string>(lang);
  const [translation, setTranslation] = useState<AiTranslation | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(true);
  const [translationNote, setTranslationNote] =
    useState<TranslationNote | null>(null);
  const translationRequest = useRef(0);

  useEffect(() => {
    setTargetLanguage(lang);
  }, [lang, message.id]);
  useEffect(() => {
    translationRequest.current++;
    setTranslation(null);
    setTranslationError(null);
    setTranslationNote(null);
    setTranslating(false);
  }, [lang, message.id, message.textBody, message.htmlBody]);
  const translateMessage = async (target: string) => {
    const request = ++translationRequest.current;
    setTargetLanguage(target);
    setShowTranslation(true);
    setTranslationError(null);
    setTranslationNote(null);
    try {
      const input = prepareTranslationText(extractMessageText(message));
      if (!input.text) {
        // Nothing to send; not an error.
        setTranslation(null);
        setTranslating(false);
        setTranslationNote("empty");
        return;
      }
      const note = input.truncated ? "truncated" : null;
      const key = JSON.stringify([message.id, input.text, target]);
      const cached = translationCache.get(key);
      if (cached) {
        // `request` is already the newest, so an older in-flight call is still ignored.
        setTranslating(false);
        const same = isSameLanguage(cached.detectedLanguage, target);
        setTranslation(same ? null : cached);
        setTranslationNote(same ? "same" : note);
        return;
      }
      setTranslation(null);
      setTranslating(true);
      const result = await backend.aiTranslate({
        text: input.text,
        targetLanguage: target,
      });
      translationCache.set(key, result);
      if (translationRequest.current === request) {
        // Already in the target language: say so instead of showing an identical copy.
        const same = isSameLanguage(result.detectedLanguage, target);
        setTranslation(same ? null : result);
        setTranslationNote(same ? "same" : note);
      }
    } catch (err) {
      if (translationRequest.current === request)
        setTranslationError(describeError(lang, err));
    } finally {
      if (translationRequest.current === request) setTranslating(false);
    }
  };

  const toggleShowTranslation = () => setShowTranslation((value) => !value);

  return {
    targetLanguage,
    translation,
    translationError,
    translating,
    showTranslation,
    translationNote,
    translateMessage,
    toggleShowTranslation,
  };
}
