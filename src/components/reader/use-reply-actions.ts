// Reply, reply to all, forward and print for the open conversation.
import { useCallback } from "react";
import { ComposerApi } from "@/components/composer";
import { ToastApi } from "@/components/ui";
import type { Message, Settings } from "@/lib/backend/types";
import { describeError, TranslateVars, Lang } from "@/lib/i18n";
import { openPrintView } from "./print-thread";
import "./strings";

export function useReplyActions({
  composer,
  mailboxId,
  subject,
  messages,
  lang,
  t,
  settings,
  allowedImages,
  toast,
}: {
  composer: ComposerApi;
  mailboxId: string | undefined;
  subject: string;
  messages: Message[];
  lang: Lang;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  settings: Settings;
  allowedImages: Set<string>;
  toast: ToastApi;
}) {
  const handleReply = useCallback(
    (msg: Message) => {
      composer.open({
        mode: "reply",
        message: msg,
        mailboxId: mailboxId ?? msg.mailboxId,
      });
    },
    [composer, mailboxId],
  );

  const handleReplyAll = useCallback(
    (msg: Message) => {
      composer.open({
        mode: "replyAll",
        message: msg,
        mailboxId: mailboxId ?? msg.mailboxId,
      });
    },
    [composer, mailboxId],
  );

  const handleForward = useCallback(
    (msg: Message) => {
      composer.open({
        mode: "forward",
        message: msg,
        mailboxId: mailboxId ?? msg.mailboxId,
      });
    },
    [composer, mailboxId],
  );

  const handlePrint = useCallback(() => {
    try {
      const ok = openPrintView(
        subject,
        messages,
        lang,
        t,
        settings.loadRemoteImages === "always",
        allowedImages,
        () => toast({ message: t("reader.toast.printBlocked"), tone: "error" }),
      );
      if (!ok)
        toast({ message: t("reader.toast.printBlocked"), tone: "error" });
    } catch (err) {
      toast({ message: describeError(lang, err), tone: "error" });
    }
  }, [
    subject,
    messages,
    lang,
    t,
    settings.loadRemoteImages,
    toast,
    allowedImages,
  ]);

  return {
    handleReply,
    handleReplyAll,
    handleForward,
    handlePrint,
  };
}
