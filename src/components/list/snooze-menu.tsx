'use client';

import { useId, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers/app-provider';
import { Button, Dialog, Menu, type MenuItem } from '@/components/ui';
import { buildSnoozeOptions } from '@/components/reader/reader-logic';
import { fromLocalInputValue, snoozePresets, toLocalInputValue } from '@/lib/mail/threads';
import { registerStrings } from '@/lib/i18n';
import formStyles from '@/components/ui/form.module.css';
import './strings';

registerStrings({ 'snooze.weekend': { de: 'Dieses Wochenende · {time}', en: 'This weekend · {time}' } });

export interface SnoozeMenuProps {
  /** Called with the ISO timestamp to snooze until. */
  onPick: (isoUntil: string) => void;
  /** Trigger label (default "Snooze"). */
  label?: string;
  size?: 'sm' | 'md';
  align?: 'start' | 'end';
  placement?: 'bottom' | 'top';
  disabled?: boolean;
  className?: string;
}

export { buildSnoozeOptions, type SnoozeOption } from '@/components/reader/reader-logic';

/** Snooze picker: later today, tomorrow 08:00, this weekend, next Monday 08:00, or a custom date and time. */
export function SnoozeMenu({ onPick, label, size = 'md', align = 'end', placement, disabled, className }: SnoozeMenuProps) {
  const { t, lang } = useApp();
  const [customOpen, setCustomOpen] = useState(false);
  // Recomputed on every render; the menu re-renders when opened, so presets stay current.
  const items: MenuItem[] = buildSnoozeOptions(t, lang, new Date()).map<MenuItem>((option) => ({
    id: option.id,
    label: option.label,
    icon: option.date ? 'alarm' : 'edit',
    onSelect: () => option.date ? onPick(option.date.toISOString()) : setCustomOpen(true),
  }));

  return (
    <>
      <Menu
        label={label ?? t('snooze.label')}
        icon="alarm"
        items={items}
        size={size}
        align={align}
        placement={placement}
        disabled={disabled}
        className={className}
      />
      {customOpen && (
        <CustomSnoozeDialog
          onClose={() => setCustomOpen(false)}
          onPick={(iso) => {
            setCustomOpen(false);
            onPick(iso);
          }}
        />
      )}
    </>
  );
}

export function CustomSnoozeDialog({ onClose, onPick }: { onClose: () => void; onPick: (iso: string) => void }) {
  const { t } = useApp();
  const formId = useId();
  const inputId = useId();
  const [value, setValue] = useState(() => toLocalInputValue(snoozePresets(new Date()).tomorrow));
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const d = fromLocalInputValue(value);
    if (!d || d.getTime() <= Date.now()) {
      setError(t('snooze.past'));
      return;
    }
    onPick(d.toISOString());
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('snooze.customTitle')}
      size="sm"
      closeLabel={t('common.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId} icon="alarm">
            {t('snooze.confirm')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className={formStyles.field}>
        <label htmlFor={inputId} className={formStyles.label}>
          {t('snooze.when')}
        </label>
        <input
          id={inputId}
          type="datetime-local"
          className={formStyles.input}
          value={value}
          min={toLocalInputValue(new Date())}
          required
          autoFocus
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-err` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
        />
        {error && (
          <span id={`${inputId}-err`} className={formStyles.error} role="alert">
            {error}
          </span>
        )}
      </form>
    </Dialog>
  );
}
