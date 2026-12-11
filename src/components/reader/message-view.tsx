'use client';

// One mail inside a conversation: sender, recipients, body, attachments and the
// translate button. The body is cleaned first (lib/mail/sanitize.ts).
// Used by ThreadReader.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/providers/app-provider';
import { Avatar, Badge, Button, Icon, IconButton, Menu, useToast } from '@/components/ui';
import { AI_LANGUAGES } from '@/lib/ai';
import type { AiTranslation, AttachmentMeta, Message } from '@/lib/backend/types';
import { describeError, formatFullDate, formatListTime, type TranslateVars } from '@/lib/i18n';
import { sanitizeEmailHtml } from '@/lib/mail/sanitize';
import { PlainTextBody } from './plain-text-body';
import { isSameLanguage, prepareTranslationText } from './reader-logic';
import { SafeHtmlFrame } from './safe-html-frame';
import styles from './message-view.module.css';

export interface MessageViewProps {
  message: Message;
  defaultExpanded: boolean;
  isLatest: boolean;
  canCollapse: boolean;
  userAddresses: string[];
  onReply: (message: Message) => void;
  onReplyAll: (message: Message) => void;
  onForward: (message: Message) => void;
  expansion?: { expanded: boolean; version: number };
  allowImagesLocal: boolean;
  onAllowImages: (id: string) => void;
}

const translationCache = new Map<string, AiTranslation>();
const DOWNLOAD_ALL_DELAY_MS = 150;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function isImageAttachment(a: AttachmentMeta): boolean {
  return a.contentType.toLowerCase().startsWith('image/');
}

/** Only a declared `application/pdf` may be opened in a tab; the filename is attacker-controlled. */
function isPdfAttachment(a: AttachmentMeta): boolean {
  return a.contentType.trim().toLowerCase() === 'application/pdf';
}

/** A `data:` URL must itself declare `application/pdf` before it may be opened. */
function canOpenAsPdf(url: string): boolean {
  const u = url.trim();
  if (/^data:/i.test(u)) return /^data:application\/pdf[;,]/i.test(u);
  return /^(blob:|https:)/i.test(u);
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function shortRecipientName(
  raw: string,
  userSet: Set<string>,
  meLabel: string,
): string {
  const cleaned = raw.trim();
  const angleMatch = /^(.*?)<([^>]+)>$/.exec(cleaned);
  const addr = (angleMatch ? angleMatch[2]! : cleaned).trim().toLowerCase();
  if (userSet.has(addr)) return meLabel;
  if (angleMatch && angleMatch[1]!.trim()) {
    return angleMatch[1]!.trim().replace(/^["']|["']$/g, '').split(/\s+/)[0]!;
  }
  return addr.split('@')[0] || cleaned;
}

function formatRecipientSummary(
  to: string[],
  cc: string[],
  userAddresses: string[],
  t: (key: string, vars?: TranslateVars) => string,
): string {
  const all = [...to, ...cc].filter(Boolean);
  if (all.length === 0) return '';
  const userSet = new Set(userAddresses.map((a) => a.toLowerCase()));
  const meLabel = t('reader.toMe');
  const names = all.map((r) => shortRecipientName(r, userSet, meLabel));
  const shown = names.slice(0, 2).join(', ');
  const extra = names.length > 2 ? ` +${names.length - 2}` : '';
  return t('reader.toPrefix', { list: `${shown}${extra}` });
}

/**
 * Checks whether `htmlBody` carries rich HTML (tables, images, styles, headings, links, formatting)
 * as opposed to plain text auto-wrapped in `<p>` / `<br>` tags.
 * Plain-text messages render directly on the themed card surface (avoiding bright white glare in dark mode),
 * while rich HTML / newsletters or messages with no `textBody` render in the sandboxed `<SafeHtmlFrame>`.
 */
function isRichHtmlBody(htmlBody: string, textBody: string): boolean {
  const trimmed = htmlBody.trim();
  if (!trimmed) return false;
  if (!textBody || !textBody.trim()) return true;
  if (
    /<(style|table|img|picture|svg|video|audio|iframe|form|ul|ol|li|h[1-6]|blockquote|hr|div|span|a|b|strong|i|em|u|code|pre|font|center)\b/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (/\s(style|class|bgcolor|background|color|width|height|align)=/i.test(trimmed)) {
    return true;
  }
  return false;
}

function AttachmentItem({ attachment }: { attachment: AttachmentMeta }) {
  const { backend, lang, t } = useApp();
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState(false);
  const [busy, setBusy] = useState(false);

  const isImg = isImageAttachment(attachment);
  const isPdf = isPdfAttachment(attachment);

  useEffect(() => {
    if (!isImg) return;
    let cancelled = false;
    backend
      .attachmentUrl(attachment)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch(() => {
        if (!cancelled) setThumbError(true);
      });
    return () => {
      cancelled = true;
    };
    // Keyed on the id: realtime reloads hand us new but equal attachment objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, attachment.id, isImg]);

  const resolveUrl = useCallback(async (): Promise<string | null> => {
    if (url) return url;
    setBusy(true);
    try {
      const next = await backend.attachmentUrl(attachment);
      setUrl(next);
      return next;
    } catch (err) {
      toast({ message: describeError(lang, err) || t('reader.attachmentError'), tone: 'error' });
      return null;
    } finally {
      setBusy(false);
    }
  }, [url, backend, attachment, toast, lang, t]);

  const handleDownload = async () => {
    const resolved = await resolveUrl();
    if (!resolved) return;
    triggerDownload(resolved, attachment.filename);
  };

  const handleOpenPdf = async () => {
    const resolved = await resolveUrl();
    if (!resolved) return;
    // Anything not positively a PDF is downloaded, never opened in a top-level tab.
    if (!isPdf || !canOpenAsPdf(resolved)) {
      triggerDownload(resolved, attachment.filename);
      return;
    }
    window.open(resolved, '_blank', 'noopener,noreferrer');
  };

  return (
    <li className={styles.attachmentCard}>
      <div className={styles.attachmentPreview}>
        {isImg && url && !thumbError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={attachment.filename}
            className={styles.thumb}
            onError={() => setThumbError(true)}
          />
        ) : (
          <span className={styles.attachmentIcon}>
            <Icon name={isImg ? 'image' : 'file'} size={20} />
          </span>
        )}
      </div>
      <div className={styles.attachmentMeta}>
        <span className={styles.attachmentName} title={attachment.filename}>
          {attachment.filename}
        </span>
        <span className={styles.attachmentSize}>{formatBytes(attachment.size)}</span>
      </div>
      <div className={styles.attachmentActions}>
        {isPdf && (
          <IconButton
            icon="file"
            label={t('reader.openPdf')}
            title={`${t('reader.openPdf')}: ${attachment.filename}`}
            size="sm"
            loading={busy}
            onClick={handleOpenPdf}
          />
        )}
        <IconButton
          icon="download"
          label={`${t('reader.download')}: ${attachment.filename}`}
          title={`${t('reader.download')}: ${attachment.filename}`}
          size="sm"
          loading={busy}
          onClick={handleDownload}
        />
      </div>
    </li>
  );
}

export function MessageView({
  message,
  defaultExpanded,
  isLatest,
  canCollapse,
  userAddresses,
  onReply,
  onReplyAll,
  onForward,
  expansion,
  allowImagesLocal,
  onAllowImages,
}: MessageViewProps) {
  const { backend, settings, setSettings, lang, t } = useApp();
  const toast = useToast();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showRecipients, setShowRecipients] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState<string>(lang);
  const [translation, setTranslation] = useState<AiTranslation | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(true);
  const [translationNote, setTranslationNote] = useState<'empty' | 'truncated' | 'same' | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);
  const translationRequest = useRef(0);

  // If the thread gains a new latest message, expand it when defaultExpanded flips true.
  useEffect(() => {
    if (defaultExpanded) setExpanded(true);
  }, [defaultExpanded]);

  useEffect(() => {
    if (expansion) setExpanded(expansion.expanded);
  }, [expansion]);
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
  useEffect(() => {
    if (restoreFocus.current) {
      // No collapse toggle after expanding (single message): focus the article instead.
      if (toggleRef.current) toggleRef.current.focus();
      else articleRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [expanded]);

  const dateIso = message.receivedAt ?? message.sentAt ?? message.createdAt;
  const senderLabel = message.from.name?.trim() || message.from.address;
  const allowRemoteImages = settings.loadRemoteImages === 'always' || allowImagesLocal;

  const hasHtml = Boolean(message.htmlBody && message.htmlBody.trim());
  const hasText = Boolean(message.textBody && message.textBody.trim());
  const useHtmlFrame = useMemo(
    () => hasHtml && (isRichHtmlBody(message.htmlBody, message.textBody) || message.folder === 'spam'),
    [hasHtml, message.htmlBody, message.textBody, message.folder],
  );

  const sanitized = useMemo(() => {
    if (!expanded || !useHtmlFrame) {
      return { html: '', blockedImages: 0, hasTrackingPixel: false };
    }
    return sanitizeEmailHtml(message.htmlBody, { allowRemoteImages });
  }, [expanded, useHtmlFrame, message.htmlBody, allowRemoteImages]);

  const showBlockedBar = sanitized.blockedImages > 0 && !allowRemoteImages;
  const showMutedImagesNote = !showBlockedBar && (allowImagesLocal || sanitized.hasTrackingPixel);

  const recipientSummary = useMemo(
    () => formatRecipientSummary(message.to, message.cc, userAddresses, t),
    [message.to, message.cc, userAddresses, t],
  );

  const fullDate = useMemo(() => formatFullDate(dateIso, lang), [dateIso, lang]);
  const listTime = useMemo(() => formatListTime(dateIso, lang), [dateIso, lang]);

  const translateMessage = async (target: string) => {
    const request = ++translationRequest.current;
    setTargetLanguage(target);
    setShowTranslation(true);
    setTranslationError(null);
    setTranslationNote(null);
    try {
      let text = message.textBody.trim();
      if (!text && message.htmlBody.trim()) {
        const doc = new DOMParser().parseFromString(
          sanitizeEmailHtml(message.htmlBody, { allowRemoteImages: false }).html, 'text/html',
        );
        doc.querySelectorAll('style').forEach((el) => el.remove());
        doc.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
        doc.querySelectorAll('p, div, li, blockquote, h1, h2, h3, h4, h5, h6').forEach((el) => el.append('\n'));
        text = doc.body.textContent ?? '';
      }
      const input = prepareTranslationText(text);
      if (!input.text) {
        // Nothing to send; not an error.
        setTranslation(null);
        setTranslating(false);
        setTranslationNote('empty');
        return;
      }
      const note = input.truncated ? 'truncated' : null;
      const key = JSON.stringify([message.id, input.text, target]);
      const cached = translationCache.get(key);
      if (cached) {
        // `request` is already the newest, so an older in-flight call is still ignored.
        setTranslating(false);
        const same = isSameLanguage(cached.detectedLanguage, target);
        setTranslation(same ? null : cached);
        setTranslationNote(same ? 'same' : note);
        return;
      }
      setTranslation(null);
      setTranslating(true);
      const result = await backend.aiTranslate({ text: input.text, targetLanguage: target });
      translationCache.set(key, result);
      if (translationRequest.current === request) {
        // Already in the target language: say so instead of showing an identical copy.
        const same = isSameLanguage(result.detectedLanguage, target);
        setTranslation(same ? null : result);
        setTranslationNote(same ? 'same' : note);
      }
    } catch (err) {
      if (translationRequest.current === request) setTranslationError(describeError(lang, err));
    } finally {
      if (translationRequest.current === request) setTranslating(false);
    }
  };
  const languageName = (code: string) => AI_LANGUAGES.find((item) => item.code === code)?.[lang] ?? code;
  const downloadAll = async () => {
    if (downloadingAll) return;
    setDownloadingAll(true);
    try {
      for (const [index, attachment] of message.attachments.entries()) {
        // Browsers drop rapid back-to-back downloads; space them out a little.
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_ALL_DELAY_MS));
        const url = await backend.attachmentUrl(attachment);
        triggerDownload(url, attachment.filename);
      }
    } catch (err) {
      toast({ message: describeError(lang, err), tone: 'error' });
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleAlwaysShowImages = async () => {
    // Never rejects; on failure the provider rolled the value back and showed an error toast.
    const saved = await setSettings({ loadRemoteImages: 'always' });
    if (saved) toast({ message: t('reader.toast.alwaysImages'), tone: 'success' });
  };

  if (!expanded) {
    const previewText = message.preview || t('reader.emptyBody');
    return (
      <article className={styles.card}>
        <button
          type="button"
          ref={toggleRef}
          className={styles.collapsedRow}
          aria-expanded={false}
          aria-label={`${senderLabel} ${previewText} ${listTime} — ${t('reader.expandMessage')}`}
          onClick={() => { restoreFocus.current = true; setExpanded(true); }}
        >
          <Avatar name={message.from.name} address={message.from.address} size="sm" />
          <span className={styles.collapsedSender}>{senderLabel}</span>
          <span className={styles.collapsedPreview}>{previewText}</span>
          {message.hasAttachments && (
            <span className={styles.collapsedAttach} aria-hidden="true">
              <Icon name="paperclip" size={14} />
            </span>
          )}
          <time className={styles.collapsedDate} dateTime={dateIso} title={fullDate}>{listTime}</time>
          <span className={styles.collapsedChevron} aria-hidden="true">
            <Icon name="chevron-down" size={16} />
          </span>
        </button>
      </article>
    );
  }

  return (
    <article className={styles.card} ref={articleRef} tabIndex={-1} aria-label={senderLabel}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <div className={styles.avatarWrap}>
            <Avatar name={message.from.name} address={message.from.address} size="md" />
          </div>
          <div className={styles.headerContent}>
            <div className={styles.headerFirstRow}>
              {canCollapse ? (
                <button
                  type="button"
                  ref={toggleRef}
                  className={styles.senderCollapseButton}
                  aria-expanded={true}
                  aria-label={`${senderLabel} ${message.from.name ? `<${message.from.address}> ` : ''}— ${t('reader.collapseMessage')}`}
                  onClick={() => { restoreFocus.current = true; setExpanded(false); }}
                >
                  <span className={styles.senderName}>{senderLabel}</span>
                  {message.from.name && (
                    <span className={styles.senderAddress}>&lt;{message.from.address}&gt;</span>
                  )}
                </button>
              ) : (
                <div className={styles.senderLine}>
                  <span className={styles.senderName}>{senderLabel}</span>
                  {message.from.name && (
                    <span className={styles.senderAddress}>&lt;{message.from.address}&gt;</span>
                  )}
                </div>
              )}

              <div className={styles.headerRight}>
                <div className={styles.dateBlock}>
                  <time dateTime={dateIso} title={fullDate}>
                    {listTime}
                  </time>
                </div>
                <div className={styles.headerActions}>
                  <IconButton
                    icon="reply"
                    label={`${t('reader.reply')} (r)`}
                    size="sm"
                    onClick={() => onReply(message)}
                  />
                  <IconButton
                    icon="reply-all"
                    label={`${t('reader.replyAll')} (a)`}
                    size="sm"
                    onClick={() => onReplyAll(message)}
                  />
                  <IconButton
                    icon="forward"
                    label={`${t('reader.forward')} (f)`}
                    size="sm"
                    onClick={() => onForward(message)}
                  />
                </div>
              </div>
            </div>

            {(recipientSummary || message.bcc.length > 0) && (
              <div className={styles.recipientLine}>
                <button
                  type="button"
                  className={styles.recipientToggle}
                  aria-expanded={showRecipients}
                  aria-label={`${recipientSummary} — ${t(showRecipients ? 'reader.hideDetails' : 'reader.showDetails')}`}
                  onClick={() => setShowRecipients((v) => !v)}
                >
                  <span>{recipientSummary || t('reader.showDetails')}</span>
                  <Icon
                    name="chevron-down"
                    size={14}
                    className={showRecipients ? styles.chevronOpen : undefined}
                  />
                </button>
              </div>
            )}

            <div className={styles.phoneDateLine}>
              <time dateTime={dateIso} title={fullDate}>
                {listTime}
              </time>
            </div>
          </div>
        </div>
        <div className={styles.translateBar}>
          <Button size="sm" variant="ghost" icon="translate" loading={translating} onClick={() => void translateMessage(targetLanguage)}>
            {t(translating ? 'reader.translating' : 'reader.translate')}
          </Button>
          <Menu
            label={t('reader.translateLanguage')}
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
      </header>

      {showRecipients && (
        <div className={styles.recipientDetails}>
          {message.from.address && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>{t('reader.print.from')}</span>
              <span className={styles.detailValue}>
                {message.from.name ? `${message.from.name} <${message.from.address}>` : message.from.address}
              </span>
            </div>
          )}
          {message.to.length > 0 && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>{t('reader.toFull')}</span>
              <span className={styles.detailValue}>{message.to.join(', ')}</span>
            </div>
          )}
          {message.cc.length > 0 && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>{t('reader.ccPrefix')}</span>
              <span className={styles.detailValue}>{message.cc.join(', ')}</span>
            </div>
          )}
          {message.bcc.length > 0 && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>{t('reader.bccPrefix')}</span>
              <span className={styles.detailValue}>{message.bcc.join(', ')}</span>
            </div>
          )}
        </div>
      )}

      {showBlockedBar && (
        <div
          className={styles.privacyBar}
          role="region"
          aria-label={t('reader.imagesBlocked')}
        >
          <span className={styles.privacyInline}>
            <Icon name="image" size={16} />
            <span className={styles.privacyLabel}>{t('reader.imagesBlockedShort')}</span>
            <span className={styles.privacyDot} aria-hidden="true">·</span>
            <button
              type="button"
              className={styles.privacyLink}
              onClick={() => onAllowImages(message.id)}
            >
              {t('reader.showImages')}
            </button>
            <span className={styles.privacyDot} aria-hidden="true">·</span>
            <button
              type="button"
              className={styles.privacyLinkMuted}
              onClick={handleAlwaysShowImages}
            >
              {t('reader.alwaysShowImages')}
            </button>
            {sanitized.hasTrackingPixel && (
              <Badge tone="neutral" className={styles.privacyBadge}>
                {t('reader.trackingPixelRemoved')}
              </Badge>
            )}
          </span>
        </div>
      )}

      {showMutedImagesNote && (
        <div className={styles.privacyCollapsedLine}>
          <span>
            {allowImagesLocal && sanitized.hasTrackingPixel
              ? `${t('reader.imagesShown')} · ${t('reader.trackingPixelRemoved')}`
              : allowImagesLocal
                ? t('reader.imagesShown')
                : t('reader.trackingPixelRemoved')}
          </span>
        </div>
      )}

      {translationError && (
        <div className={styles.translationError} role="alert">
          <span>{translationError}</span>
          <Button size="sm" variant="ghost" onClick={() => void translateMessage(targetLanguage)}>{t('common.retry')}</Button>
        </div>
      )}
      {translation && (
        <div className={styles.translation}>
          <div className={styles.translationHeader}>
            <Badge tone="neutral">{t('reader.translated', {
              from: translation.detectedLanguage ? languageName(translation.detectedLanguage) : t('reader.unknownLanguage'),
              to: languageName(targetLanguage),
            })}</Badge>
            <button type="button" className={styles.privacyLink} onClick={() => setShowTranslation((value) => !value)}>
              {t(showTranslation ? 'reader.showOriginal' : 'reader.showTranslation')}
            </button>
          </div>
          {showTranslation && translationNote === 'truncated' && (
            <p className={styles.translationNote}>{t('reader.translationTruncated')}</p>
          )}
          {showTranslation && <PlainTextBody text={translation.text} />}
        </div>
      )}
      {(translationNote === 'empty' || translationNote === 'same') && (
        <div className={styles.privacyCollapsedLine} role="status">
          <span>{translationNote === 'same'
            ? t('reader.alreadyInLanguage', { language: languageName(targetLanguage) })
            : t('reader.nothingToTranslate')}</span>
        </div>
      )}

      <div className={useHtmlFrame ? styles.bodyFrame : styles.body}>
        {useHtmlFrame && sanitized.html.trim() ? (
          <SafeHtmlFrame html={sanitized.html} allowRemoteImages={allowRemoteImages} />
        ) : hasText ? (
          <PlainTextBody text={message.textBody} />
        ) : (
          <p className={styles.emptyBody}>{t('reader.emptyBody')}</p>
        )}
      </div>

      {message.attachments.length > 0 && (
        <section
          className={styles.attachments}
          aria-label={t('reader.attachments', { count: message.attachments.length })}
        >
          <h3 className={styles.attachmentsHeading}>
            <Icon name="paperclip" size={16} />
            <span>
              {message.attachments.length === 1
                ? t('reader.attachmentOne')
                : t('reader.attachments', { count: message.attachments.length })}
            </span>
          </h3>
          {message.attachments.length >= 2 && (
            <Button
              size="sm"
              variant="ghost"
              icon="download"
              loading={downloadingAll}
              disabled={downloadingAll}
              aria-busy={downloadingAll || undefined}
              onClick={() => void downloadAll()}
            >
              {t('reader.downloadAll')}
            </Button>
          )}
          <ul className={styles.attachmentList} role="list">
            {message.attachments.map((att) => (
              <AttachmentItem key={att.id} attachment={att} />
            ))}
          </ul>
        </section>
      )}

      {canCollapse && !isLatest && (
        <div className={styles.phoneMessageFooterActions}>
          <button
            type="button"
            className={styles.phoneMessageActionBtn}
            onClick={() => onReply(message)}
          >
            <Icon name="reply" size={16} />
            <span>{t('reader.reply')}</span>
          </button>
          <button
            type="button"
            className={styles.phoneMessageActionBtn}
            onClick={() => onReplyAll(message)}
          >
            <Icon name="reply-all" size={16} />
            <span>{t('reader.replyAllShort')}</span>
          </button>
          <button
            type="button"
            className={styles.phoneMessageActionBtn}
            onClick={() => onForward(message)}
          >
            <Icon name="forward" size={16} />
            <span>{t('reader.forward')}</span>
          </button>
        </div>
      )}
    </article>
  );
}
