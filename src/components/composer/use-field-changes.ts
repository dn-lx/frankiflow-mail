// Handlers for typing in the fields and body, and inserting templates.
import type { Template } from "@/lib/backend/types";
import { cleanHtml } from "./html";
import { type RichEditorHandle } from "./rich-editor";
import { pickSignature } from "./snapshot";
import type { ComposeAttachment, Recipient } from "./types";
import type { Dispatch, SetStateAction, RefObject } from "react";
import type { Resources } from "./composer-window";

export function useFieldChanges({
  patchState,
  setTo,
  markChanged,
  setCc,
  setBcc,
  setSubject,
  stateRef,
  setMailboxId,
  editor,
  resources,
  lastHtml,
}: {
  patchState: (
    patch: Partial<{
      mailboxId: string;
      to: Recipient[];
      cc: Recipient[];
      bcc: Recipient[];
      showCc: boolean;
      showBcc: boolean;
      subject: string;
      attachments: ComposeAttachment[];
    }>,
  ) => void;
  setTo: Dispatch<SetStateAction<Recipient[]>>;
  markChanged: () => void;
  setCc: Dispatch<SetStateAction<Recipient[]>>;
  setBcc: Dispatch<SetStateAction<Recipient[]>>;
  setSubject: Dispatch<SetStateAction<string>>;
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
  setMailboxId: Dispatch<SetStateAction<string>>;
  editor: RefObject<RichEditorHandle | null>;
  resources: Resources;
  lastHtml: RefObject<string>;
}) {
  /* ----- field changes ----- */

  const changeTo = (next: Recipient[]) => {
    patchState({ to: next });
    setTo(next);
    markChanged();
  };
  const changeCc = (next: Recipient[]) => {
    patchState({ cc: next });
    setCc(next);
    markChanged();
  };
  const changeBcc = (next: Recipient[]) => {
    patchState({ bcc: next });
    setBcc(next);
    markChanged();
  };
  const changeSubject = (next: string) => {
    patchState({ subject: next });
    setSubject(next);
    markChanged();
  };

  const changeFrom = (id: string) => {
    if (id === stateRef.current.mailboxId) return;
    patchState({ mailboxId: id });
    setMailboxId(id);
    editor.current?.setSignature(pickSignature(resources.signatures, id)?.html);
    if (editor.current) lastHtml.current = editor.current.getHtml();
    markChanged();
  };

  const onEditorInput = () => {
    // Keep the latest body HTML in sync: during unmount the editor ref is already
    // detached, and buildDraft() then falls back to lastHtml.
    lastHtml.current = editor.current?.getHtml() ?? lastHtml.current;
    markChanged();
  };

  const insertTemplate = (tpl: Template) => {
    if (!stateRef.current.subject.trim() && tpl.subject)
      setSubject(tpl.subject);
    const html = cleanHtml(tpl.html, { allowRemoteImages: true });
    if (html) editor.current?.insertHtml(html);
    markChanged();
  };

  return {
    changeSubject,
    insertTemplate,
    changeFrom,
    changeTo,
    changeCc,
    changeBcc,
    onEditorInput,
  };
}
