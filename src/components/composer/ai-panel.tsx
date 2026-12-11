'use client';

// The AI help box in the writing window: you describe the mail, pick tone, length and
// language, then insert or replace your text with the suggestion. It never sends.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { AiDraft, AiLength, AiTone } from '@/lib/backend/types';
import { AI_LANGUAGES, isAbortError } from '@/lib/ai';
import { describeError } from '@/lib/i18n';
import { useApp } from '../providers/app-provider';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Icon } from '../ui/icon';
import { IconButton } from '../ui/icon-button';
import { Select } from '../ui/select';
import { Spinner } from '../ui/spinner';
import { AI_LENGTHS, AI_PROMPT_MAX, AI_TONES, buildGenerateRequest } from './ai-core.ts';
import styles from './ai-panel.module.css';
import './strings';

export interface AiPanelProps {
  id: string;
  /** Present when replying: the conversation the AI may use as context. */
  replyContext?: { subject: string; text: string };
  onInsert: (draft: AiDraft, useSubject: boolean) => void;
  onReplace: (draft: AiDraft, useSubject: boolean) => void;
  /** Closes the panel; the parent returns focus to the trigger. */
  onClose: () => void;
}

type Status = 'idle' | 'generating' | 'error' | 'result';

/**
 * "Write with AI": prompt, tone, length and language; the draft is shown as a preview and only
 * reaches the editor through Insert or Replace. Stop and closing abort the request; a result that
 * still arrives afterwards is ignored.
 */
export function AiPanel({ id, replyContext, onInsert, onReplace, onClose }: AiPanelProps) {
  const { backend, t, lang, online } = useApp();
  const [prompt, setPrompt] = useState('');
  const [tone, setTone] = useState<AiTone>('neutral');
  const [length, setLength] = useState<AiLength>('medium');
  const [language, setLanguage] = useState<string>(lang);
  const [useContext, setUseContext] = useState(true);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [promptError, setPromptError] = useState('');
  const [result, setResult] = useState<AiDraft | null>(null);
  const [useSubject, setUseSubject] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const seq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const promptId = `${baseId}-prompt`;
  const counterId = `${baseId}-counter`;
  const promptErrorId = `${baseId}-prompt-error`;
  const offlineId = `${baseId}-offline`;
  const previewId = `${baseId}-preview`;
  const privacyId = `${baseId}-privacy`;

  const busy = status === 'generating';

  useEffect(() => {
    promptRef.current?.focus();
    // Unmounting (panel closed, window gone) aborts the request and ignores any late result.
    return () => {
      seq.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const generate = async () => {
    if (busy || !online) return;
    if (!prompt.trim()) {
      setPromptError(t('composer.ai.promptRequired'));
      promptRef.current?.focus();
      return;
    }
    const my = ++seq.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPromptError('');
    setError('');
    setAnnouncement('');
    setStatus('generating');
    // The prompt is disabled while generating: keep focus inside the panel (on Stop).
    window.requestAnimationFrame(() => actionRef.current?.focus());
    try {
      const draft = await backend.aiGenerate(
        buildGenerateRequest({
          prompt,
          tone,
          length,
          language,
          reply: replyContext && useContext ? replyContext : undefined,
        }),
        controller.signal,
      );
      if (my !== seq.current) return;
      setResult(draft);
      setUseSubject(false);
      setStatus('result');
    } catch (err) {
      if (my !== seq.current || isAbortError(err)) return;
      setError(describeError(lang, err));
      setStatus('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const abortRequest = () => {
    seq.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const stop = () => {
    abortRequest();
    setStatus(result ? 'result' : 'idle');
    setAnnouncement(t('composer.ai.stopped'));
  };

  const discard = () => {
    setResult(null);
    setStatus('idle');
    window.requestAnimationFrame(() => promptRef.current?.focus());
  };

  const close = () => {
    abortRequest();
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      // Inside the panel the shortcut generates; it must never send the message.
      e.preventDefault();
      e.stopPropagation();
      void generate();
    }
  };

  const languageOptions = AI_LANGUAGES.map((l) => ({ value: l.code, label: lang === 'de' ? l.de : l.en }));
  const promptDescribedBy = [counterId, promptError && promptErrorId].filter(Boolean).join(' ');

  return (
    <section
      id={id}
      className={styles.panel}
      aria-labelledby={titleId}
      aria-describedby={privacyId}
      aria-busy={busy || undefined}
      onKeyDown={onKeyDown}
    >
      <header className={styles.header}>
        <Icon name="sparkle" size={16} className={styles.headerIcon} />
        <h3 id={titleId} className={styles.title}>
          {t('composer.ai.title')}
        </h3>
        <IconButton icon="x" size="sm" label={t('composer.ai.close')} onClick={close} />
      </header>

      <div className={styles.field}>
        <label htmlFor={promptId} className={styles.label}>
          {t('composer.ai.prompt')}
        </label>
        <textarea
          ref={promptRef}
          id={promptId}
          className={styles.prompt}
          rows={3}
          maxLength={AI_PROMPT_MAX}
          required
          aria-invalid={promptError ? true : undefined}
          aria-describedby={promptDescribedBy}
          placeholder={t('composer.ai.promptPlaceholder')}
          value={prompt}
          disabled={busy}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (promptError) setPromptError('');
          }}
        />
        <div className={styles.meta}>
          {promptError ? (
            <span id={promptErrorId} className={styles.fieldError} role="alert">
              {promptError}
            </span>
          ) : (
            <span />
          )}
          <span id={counterId} className={styles.counter}>
            {t('composer.ai.counter', { count: prompt.length, max: AI_PROMPT_MAX })}
          </span>
        </div>
      </div>

      <div className={styles.controls}>
        <Select
          label={t('composer.ai.tone')}
          value={tone}
          disabled={busy}
          onChange={(e) => setTone(e.target.value as AiTone)}
          options={AI_TONES.map((v) => ({ value: v, label: t(`composer.ai.tone.${v}`) }))}
        />
        <Select
          label={t('composer.ai.length')}
          value={length}
          disabled={busy}
          onChange={(e) => setLength(e.target.value as AiLength)}
          options={AI_LENGTHS.map((v) => ({ value: v, label: t(`composer.ai.length.${v}`) }))}
        />
        <Select
          label={t('composer.ai.language')}
          value={language}
          disabled={busy}
          onChange={(e) => setLanguage(e.target.value)}
          options={languageOptions}
        />
      </div>

      {replyContext && (
        <Checkbox
          label={t('composer.ai.useContext')}
          checked={useContext}
          disabled={busy}
          onChange={(e) => setUseContext(e.target.checked)}
        />
      )}

      {status === 'error' && (
        <div className={styles.alert} role="alert">
          <Icon name="alert" size={16} />
          <span className={styles.alertText}>{error}</span>
          <Button size="sm" icon="refresh" disabled={!online} onClick={() => void generate()}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      {status === 'result' && result && (
        <div className={styles.preview} role="group" aria-labelledby={previewId}>
          <p id={previewId} className={styles.previewLabel}>
            {t('composer.ai.preview')}
          </p>
          {result.subject && (
            <p className={styles.previewSubject}>
              <span className={styles.previewKey}>{t('composer.ai.previewSubject')}:</span> {result.subject}
            </p>
          )}
          <div className={styles.previewBody}>{result.text}</div>
          {result.subject && (
            <Checkbox
              label={t('composer.ai.useSubject')}
              checked={useSubject}
              onChange={(e) => setUseSubject(e.target.checked)}
            />
          )}
          <div className={styles.previewActions}>
            <Button size="sm" variant="primary" onClick={() => onInsert(result, useSubject)}>
              {t('composer.ai.insert')}
            </Button>
            <Button size="sm" onClick={() => onReplace(result, useSubject)}>
              {t('composer.ai.replace')}
            </Button>
            <Button size="sm" variant="ghost" icon="refresh" disabled={!online} onClick={() => void generate()}>
              {t('composer.ai.regenerate')}
            </Button>
            <Button size="sm" variant="ghost" onClick={discard}>
              {t('composer.ai.discard')}
            </Button>
          </div>
        </div>
      )}

      {status !== 'result' && (
        <div className={styles.actions}>
          {/* One button that turns into Stop, so focus stays on it. */}
          <Button
            ref={actionRef}
            variant={busy ? 'secondary' : 'primary'}
            icon={busy ? 'x' : 'sparkle'}
            disabled={!busy && !online}
            title={busy ? undefined : t('composer.ai.generateHint')}
            aria-describedby={!online && !busy ? offlineId : undefined}
            onClick={busy ? stop : () => void generate()}
          >
            {busy ? t('composer.ai.stop') : t('composer.ai.generate')}
          </Button>
          <span className={styles.status} role="status" aria-live="polite">
            {busy ? (
              <>
                <Spinner size="sm" />
                {t('composer.ai.generating')}
              </>
            ) : (
              announcement
            )}
          </span>
        </div>
      )}
      {!online && (
        <p id={offlineId} className={styles.offline}>
          <Icon name="alert" size={16} />
          {t('composer.ai.offline')}
        </p>
      )}

      <p id={privacyId} className={styles.privacy}>
        {t('composer.ai.privacy')}
      </p>
    </section>
  );
}
