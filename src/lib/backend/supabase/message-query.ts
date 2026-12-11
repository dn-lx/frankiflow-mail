// Builds the database query for a folder, a search and paging.

import type { Folder } from '../types.ts';
import { supabase } from './client.ts';
import { addresses, string, type Row } from './map.ts';
import { TABLE } from './db-requests.ts';

export const FOLDERS: Folder[] = ['inbox', 'sent', 'drafts', 'scheduled', 'snoozed', 'archive', 'spam', 'trash', 'starred', 'all'];
export const RECIPIENT_SCAN_BATCH = 200;

// Recipient (`to:`/`cc:`) search filters in the browser. A page stops after the soft limit once it
// has at least one match; without a match it keeps scanning up to the hard cap. Known limit: an
// account with no match in 25000 consecutive rows still gets an empty page with a cursor, and
// the list then offers "load more" for the next 25000 rows.
export const RECIPIENT_SCAN_LIMIT = 5000;

export const RECIPIENT_SCAN_MAX = 25_000;

export function quoted(value: string): string {
  // PostgREST quoted values protect commas, parentheses, quotes and backslashes.
  return JSON.stringify(value);
}

export function like(value: string): string {
  return value.replace(/[\\%_,()]/g, character => `\\${character}`);
}

export function pattern(value: string): string { return `%${like(value)}%`; }

export function selectMessages(selection = '*', head = false) {
  return supabase.from(TABLE.messages).select(selection, head ? { count: 'exact', head: true } : {});
}

type MessageQuery = ReturnType<typeof selectMessages>;

// One folder policy for lists and counts, matching the demo backend:
// `all` excludes spam, trash, drafts and scheduled; `starred` excludes trash and spam.
export function inFolder(query: MessageQuery, folder: Folder, now: string): MessageQuery {
  if (folder === 'all') {
    return query.or('folder.is.null,folder.not.in.(spam,trash,drafts,scheduled)')
      .or('direction.is.null,direction.neq.draft');
  }
  if (folder === 'starred') return query.eq('is_starred', true).or('folder.is.null,folder.not.in.(trash,spam)');
  if (folder === 'inbox') {
    return query.or(`folder.eq.inbox,and(folder.eq.snoozed,snoozed_until.lte.${quoted(now)})`);
  }
  if (folder === 'snoozed') {
    return query.eq('folder', 'snoozed').or(`snoozed_until.is.null,snoozed_until.gt.${quoted(now)}`);
  }
  return query.eq('folder', folder);
}

function byMessageDate(query: MessageQuery, operator: 'lt' | 'gte', date: string): MessageQuery {
  const value = quoted(date);
  return query.or(`received_at.${operator}.${value},and(received_at.is.null,sent_at.${operator}.${value}),and(received_at.is.null,sent_at.is.null,created_at.${operator}.${value})`);
}

interface SearchToken { key: string; value: string }

// Splits search text such as `from:anna "two words"` into key and value pairs.
export function searchTokens(search = ''): SearchToken[] {
  return (search.match(/(?:[^\s"]+|"[^"]*")+/g) ?? []).map(raw => {
    const token = raw.replace(/"/g, '');
    const separator = token.indexOf(':');
    return separator > 0 ? { key: token.slice(0, separator).toLowerCase(), value: token.slice(separator + 1) }
      : { key: '', value: token };
  }).filter(token => token.value.length > 0);
}

export function searchProjection(tokens: SearchToken[], labelId?: string): string {
  const selection = ['*'];
  if (labelId) selection.push('view_label:frankiflow_mail_message_labels!inner(label_id)');
  tokens.forEach((token, index) => {
    if (token.key === 'label') selection.push(`search_label_${index}:frankiflow_mail_message_labels!inner(label:frankiflow_mail_labels!inner(name))`);
  });
  return selection.join(',');
}

// Turns each search term into a database filter.
export function applySearch(query: MessageQuery, tokens: SearchToken[], now: string): MessageQuery {
  tokens.forEach((token, index) => {
    const { key, value } = token;
    const lower = value.toLowerCase();
    if (key === 'from') {
      const valuePattern = quoted(pattern(value));
      query = query.or(`from_address.ilike.${valuePattern},from_name.ilike.${valuePattern}`);
    } else if (key === 'subject') query = query.ilike('subject', pattern(value));
    // `to:` is matched in the browser (matchesRecipients): text[] columns have no ilike operator.
    else if (key === 'to') return;
    else if (key === 'label') query = query.ilike(`search_label_${index}.label.name`, pattern(value));
    else if (key === 'is') {
      if (lower === 'unread') query = query.or('is_read.eq.false,is_read.is.null');
      if (lower === 'read') query = query.eq('is_read', true);
      if (lower === 'starred') query = query.eq('is_starred', true);
      if (lower === 'unstarred') query = query.or('is_starred.eq.false,is_starred.is.null');
      if (lower === 'pinned') query = query.eq('is_pinned', true);
      if (lower === 'important') query = query.eq('priority', 'high');
      if (lower === 'muted') query = query.eq('is_muted', true);
    } else if (key === 'has' && lower === 'attachment') {
      // An embedded column inside a top-level or() is not reliably supported by PostgREST; use the flag.
      query = query.eq('has_attachments', true);
    } else if (key === 'in' && FOLDERS.includes(lower as Folder)) {
      query = inFolder(query, lower as Folder, now);
    } else if (key === 'before' || key === 'after') {
      // A bare date means midnight UTC (as in the demo): `after:` includes that day, `before:` excludes it.
      const stamp = Date.parse(value);
      if (Number.isFinite(stamp)) query = byMessageDate(query, key === 'before' ? 'lt' : 'gte', new Date(stamp).toISOString());
    } else if (!key) {
      const valuePattern = quoted(pattern(value));
      query = query.or(['subject', 'from_address', 'from_name', 'preview', 'text_body']
        .map(column => `${column}.ilike.${valuePattern}`).join(','));
    }
  });
  return query;
}

/** `to:` terms match To, Cc and Bcc case-insensitively and partially (like the demo backend). */
export function matchesRecipients(message: Row, terms: string[]): boolean {
  const haystack = [...addresses(message.to_addresses), ...addresses(message.cc_addresses),
    ...addresses(message.bcc_addresses)].join(' ').toLowerCase();
  return terms.every(term => haystack.includes(term));
}

export function cursorOf(message: Row): string { return `${string(message.created_at)}|${string(message.id)}`; }

// Paging: the cursor is "time|id" of the last row shown. The id breaks ties between equal times.
export function beforeCursor(query: MessageQuery, cursor?: string): MessageQuery {
  if (!cursor) return query;
  const [stamp, id] = cursor.split('|');
  if (!Number.isFinite(Date.parse(stamp))) throw new Error('db:22007');
  if (!id) return query.lt('created_at', stamp);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('db:22P02');
  return query.or(`created_at.lt.${quoted(stamp)},and(created_at.eq.${quoted(stamp)},id.lt.${quoted(id)})`);
}
