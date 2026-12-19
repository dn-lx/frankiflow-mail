// The shared vocabulary of the app: what a Message, Draft or Settings looks like,
// and the MailBackend interface that lists every data command a screen may call.
// Both backends (live and demo) must follow it, so a new command goes into all three.

export type Folder = 'inbox' | 'sent' | 'drafts' | 'scheduled' | 'snoozed' | 'archive' | 'spam' | 'trash' | 'starred' | 'all';
export type Priority = 'low' | 'normal' | 'high';
export interface Mailbox { id: string; address: string; displayName: string; isPrimary: boolean; canSend: boolean }
export interface Label { id: string; name: string; color: string }
export interface AttachmentMeta { id: string; messageId: string; filename: string; contentType: string; size: number }
export interface Message {
  id: string; threadId: string; mailboxId: string; direction: 'inbound' | 'outbound' | 'draft';
  folder: Exclude<Folder, 'starred' | 'all'>;
  from: { address: string; name: string }; to: string[]; cc: string[]; bcc: string[]; replyTo?: string;
  subject: string; textBody: string; htmlBody: string; preview: string;
  isRead: boolean; isStarred: boolean; isPinned: boolean; priority: Priority;
  hasAttachments: boolean; attachments: AttachmentMeta[]; labelIds: string[];
  sentAt?: string; receivedAt?: string; snoozedUntil?: string; scheduledAt?: string;
  inReplyTo?: string; references?: string; createdAt: string; updatedAt: string;
}
export interface ThreadSummary {
  id: string; subject: string; lastMessageAt: string; messageCount: number; unreadCount: number;
  participants: string[]; preview: string; isStarred: boolean; isPinned: boolean; priority: Priority;
  hasAttachments: boolean; labelIds: string[]; mailboxIds: string[]; latestMessageId: string;
}
export interface ThreadQuery { mailboxId?: string; folder: Folder; labelId?: string; search?: string; limit?: number; before?: string }
export interface MessagePatch { isRead?: boolean; isStarred?: boolean; isPinned?: boolean; priority?: Priority; folder?: Message['folder']; snoozedUntil?: string | null; labelIdsAdd?: string[]; labelIdsRemove?: string[] }
export interface OutgoingAttachment { filename: string; contentType: string; size: number; data: Blob }
export interface Draft { id?: string; mailboxId: string; to: string[]; cc: string[]; bcc: string[]; subject: string; html: string; text: string; inReplyToMessageId?: string; attachments: (OutgoingAttachment | AttachmentMeta)[]; scheduledAt?: string }
/** `ok` reports delivery; `warning` (an error code) reports failed housekeeping after a confirmed delivery. */
export interface SendResult { ok: boolean; messageId?: string; error?: string; queued?: boolean; warning?: string }
export type AiTone = 'neutral' | 'formal' | 'friendly' | 'concise';
export type AiLength = 'short' | 'medium' | 'long';
export interface AiGenerateRequest {
  prompt: string;                 // 1..2000 chars, trimmed
  tone: AiTone; length: AiLength;
  language: string;               // ISO 639-1 code of the output, e.g. 'en', 'de'
  reply?: { subject: string; text: string };  // thread context; text cut to 8000 chars by the caller
  currentDraft?: string;          // plain text of the current body, cut to 8000 chars
}
export interface AiDraft { subject: string; text: string }   // plain text; the UI turns it into HTML
// text 1..20000 chars. format 'html': text is HTML, the translation keeps its tags (the caller sanitizes the result).
export interface AiTranslateRequest { text: string; targetLanguage: string; format?: 'text' | 'html' }
export interface AiTranslation { text: string; detectedLanguage?: string }
export interface UserSession { userId: string; email: string; role: 'admin' | 'member'; mode: 'demo' | 'live' }
/** The look of the whole app: River mist, Taunus green (default), Evening (always dark) or Glass. */
export type UiStyle = 'mist' | 'taunus' | 'evening' | 'glass';
export interface Settings { style: UiStyle; theme: 'system' | 'light' | 'dark'; density: 'comfortable' | 'compact'; readingPane: 'right' | 'bottom' | 'off'; conversationView: boolean; loadRemoteImages: 'ask' | 'always'; undoSendSeconds: 0 | 5 | 10; language: 'de' | 'en' }
export interface Signature { id: string; mailboxId: string; html: string; isDefault: boolean }
export interface Template { id: string; name: string; subject: string; html: string }
export interface Contact { address: string; name: string; lastUsedAt?: string }
export interface DemoUser { email: string; name: string; role: 'admin' | 'member'; mailboxAddresses: string[] }

export interface MailBackend {
  readonly mode: 'demo' | 'live';
  // auth
  getSession(): Promise<UserSession | null>;
  signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }>;
  signOut(): Promise<void>;
  changePassword(newPassword: string): Promise<{ ok: boolean; error?: string }>;
  onChange(listener: () => void): () => void; // realtime or demo updates; returns unsubscribe
  // mail
  listMailboxes(): Promise<Mailbox[]>;
  listThreads(q: ThreadQuery): Promise<{ threads: ThreadSummary[]; nextBefore?: string }>;
  getThread(threadId: string): Promise<Message[]>; // oldest first
  updateMessages(messageIds: string[], patch: MessagePatch): Promise<void>;
  deleteForever(messageIds: string[]): Promise<void>; // only from trash/spam
  counts(mailboxId?: string): Promise<Partial<Record<Folder, number>>>; // unread per folder
  // labels
  listLabels(): Promise<Label[]>; createLabel(name: string, color: string): Promise<Label>; deleteLabel(id: string): Promise<void>;
  updateLabel(id: string, patch: { name?: string; color?: string }): Promise<Label>;
  // compose
  saveDraft(d: Draft): Promise<{ id: string }>; deleteDraft(id: string): Promise<void>;
  send(d: Draft): Promise<SendResult>;
  /**
   * Live only: cancels a scheduled send at the provider and moves the message back to Drafts
   * (files kept). Errors: send:not-cancellable|not-scheduled|cancel-failed|cancel-unsaved, auth:*,
   * permission:denied, network:offline. The demo backend cancels with drafts instead (cancelScheduled.ts).
   */
  cancelScheduled?(messageId: string): Promise<void>;
  attachmentUrl(a: AttachmentMeta): Promise<string>;
  suggestContacts(prefix: string): Promise<Contact[]>;
  // settings
  getSettings(): Promise<Settings>; saveSettings(s: Settings): Promise<void>;
  listSignatures(): Promise<Signature[]>; saveSignature(s: Signature): Promise<void>;
  listTemplates(): Promise<Template[]>; saveTemplate(t: Template): Promise<Template>; deleteTemplate(id: string): Promise<void>;
  // AI writing and translation (errors: ai:invalid|unavailable|limit|blocked|failed, auth:required)
  // An aborted `signal` rejects with an error whose name is 'AbortError' (see isAbortError in lib/ai).
  aiGenerate(req: AiGenerateRequest, signal?: AbortSignal): Promise<AiDraft>;
  aiTranslate(req: AiTranslateRequest, signal?: AbortSignal): Promise<AiTranslation>;
  // demo only (live implementation throws 'not available in live mode')
  listDemoUsers(): Promise<DemoUser[]>; createDemoUser(u: DemoUser & { password: string }): Promise<void>; resetDemo(): Promise<void>;
}
