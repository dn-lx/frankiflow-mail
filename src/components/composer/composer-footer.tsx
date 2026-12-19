"use client";

// The bar under the message: send, attach, AI, templates and discard.
import { type ReactNode } from "react";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { Menu, type MenuItem } from "../ui/menu";
import styles from "./composer-footer.module.css";
import { ConfirmState } from "./composer-form-types";
import type { TranslateVars } from "../../lib/i18n";
import type {
  RefObject,
  Dispatch,
  SetStateAction,
  ReactElement,
  JSXElementConstructor,
} from "react";

export function ComposerFooter({
  sending,
  sendDisabled,
  t,
  startSend,
  scheduleItems,
  fileInput,
  aiTrigger,
  aiOpen,
  aiPanelId,
  closeAi,
  setAiOpen,
  translateItems,
  translating,
  online,
  addFiles,
  templateItems,
  moreItems,
  statusNode,
  setConfirm,
}: {
  sending: boolean;
  sendDisabled: boolean;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  startSend: (
    scheduledAt?: string | undefined,
    skipWarnings?: boolean,
  ) => Promise<void>;
  scheduleItems: MenuItem[];
  fileInput: RefObject<HTMLInputElement | null>;
  aiTrigger: RefObject<HTMLButtonElement | null>;
  aiOpen: boolean;
  aiPanelId: string;
  closeAi: (focus?: "trigger" | "editor") => void;
  setAiOpen: Dispatch<SetStateAction<boolean>>;
  translateItems: MenuItem[];
  translating: boolean;
  online: boolean;
  addFiles: (files: File[]) => void;
  templateItems: MenuItem[];
  moreItems: MenuItem[];
  statusNode:
    | string
    | ReactElement<unknown, string | JSXElementConstructor<any>>
    | Iterable<ReactNode>
    | null;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
}) {
  return (
    <footer className={styles.footer}>
      <div className={styles.sendGroup}>
        <Button
          variant="primary"
          icon="send"
          loading={sending}
          disabled={sendDisabled}
          title={t("composer.sendHint")}
          onClick={() => void startSend()}
        >
          {t("composer.send")}
        </Button>
        <Menu
          className={styles.wideOnly}
          label={t("composer.schedule")}
          icon="clock"
          items={scheduleItems}
          placement="top"
          align="start"
          disabled={sendDisabled}
        />
      </div>
      <IconButton
        icon="paperclip"
        label={t("composer.attach.add")}
        onClick={() => fileInput.current?.click()}
      />
      <IconButton
        ref={aiTrigger}
        icon="sparkle"
        label={t("composer.ai.open")}
        aria-expanded={aiOpen}
        aria-controls={aiOpen ? aiPanelId : undefined}
        onClick={() => (aiOpen ? closeAi("trigger") : setAiOpen(true))}
      />
      <Menu
        label={t("composer.translate")}
        icon="translate"
        items={translateItems}
        placement="top"
        align="start"
        disabled={translating || !online}
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        tabIndex={-1}
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <Menu
        className={styles.wideOnly}
        label={t("composer.templates")}
        icon="file"
        items={templateItems}
        placement="top"
        align="start"
      />
      {/* Narrow widths: schedule and templates move into one overflow menu so the bar stays on one row. */}
      <Menu
        className={styles.narrowOnly}
        label={t("composer.more")}
        items={moreItems}
        placement="top"
        align="start"
      />
      <span className={styles.status} role="status" aria-live="polite">
        {statusNode}
      </span>
      <IconButton
        icon="trash"
        label={t("composer.discard")}
        onClick={() => setConfirm({ kind: "discard" })}
      />
    </footer>
  );
}
