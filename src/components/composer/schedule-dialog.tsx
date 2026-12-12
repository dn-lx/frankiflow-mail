"use client";

// Picks a custom date and time for sending later.
import { formatFullDate } from "@/lib/i18n";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { TextField } from "../ui/text-field";
import styles from "./composer-dialogs.module.css";
import { toLocalInput } from "./composer-helpers";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars, Lang } from "../../lib/i18n";

export function ScheduleDialog({
  scheduleOpen,
  setScheduleOpen,
  t,
  submitSchedule,
  scheduleValue,
  setScheduleValue,
  setScheduleError,
  scheduleError,
  lang,
}: {
  scheduleOpen: boolean;
  setScheduleOpen: Dispatch<SetStateAction<boolean>>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  submitSchedule: () => void;
  scheduleValue: string;
  setScheduleValue: Dispatch<SetStateAction<string>>;
  setScheduleError: Dispatch<SetStateAction<string>>;
  scheduleError: string;
  lang: Lang;
}) {
  return (
    <Dialog
      open={scheduleOpen}
      onClose={() => setScheduleOpen(false)}
      title={t("composer.schedule.customTitle")}
      closeLabel={t("common.close")}
      size="sm"
      footer={
        <div className={styles.dialogActions}>
          <Button onClick={() => setScheduleOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" icon="clock" onClick={submitSchedule}>
            {t("composer.schedule.confirm")}
          </Button>
        </div>
      }
    >
      <form
        className={styles.dialogForm}
        onSubmit={(e) => {
          e.preventDefault();
          submitSchedule();
        }}
      >
        <TextField
          type="datetime-local"
          label={t("composer.schedule.when")}
          value={scheduleValue}
          min={toLocalInput(new Date())}
          onChange={(e) => {
            setScheduleValue(e.target.value);
            setScheduleError("");
          }}
          error={scheduleError || undefined}
          hint={
            scheduleValue && !Number.isNaN(new Date(scheduleValue).getTime())
              ? formatFullDate(new Date(scheduleValue).toISOString(), lang)
              : undefined
          }
        />
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}
