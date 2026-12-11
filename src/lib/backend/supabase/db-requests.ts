// Runs database requests and turns their errors into the app's error codes.

import { row, rows, string, type Row } from './map.ts';

export const TABLE = {
  users: 'frankiflow_mail_users', accounts: 'frankiflow_mail_accounts',
  userAccounts: 'frankiflow_mail_user_accounts', messages: 'frankiflow_mail_messages',
  attachments: 'frankiflow_mail_attachments', labels: 'frankiflow_mail_labels',
  messageLabels: 'frankiflow_mail_message_labels', contacts: 'frankiflow_mail_contacts',
  settings: 'frankiflow_mail_settings', signatures: 'frankiflow_mail_signatures',
  templates: 'frankiflow_mail_templates', threads: 'frankiflow_mail_threads',
} as const;

export const PAGE_SIZE = 1000;
export const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Return codes only: provider/DB messages can contain addresses or message content.
export function errorFor(value: unknown, fallback = 'db:unknown'): Error {
  const detail = row(value);
  const message = value instanceof Error ? value.message : string(detail.message);
  if (/^(auth:(invalid|not-authorized|required)|network:offline|permission:denied|send:(failed|unconfirmed)|not-found|mode:live-only|invalid:[\w-]+|ai:(invalid|unavailable|limit|blocked|failed)|db:[\w-]+)$/.test(message)) {
    return new Error(message);
  }
  const code = string(detail.code);
  const status = Number(detail.status ?? detail.statusCode);
  if (offline() || value instanceof TypeError || /fetch|network|load failed/i.test(message)) return new Error('network:offline');
  if (code === '42501' || status === 403) return new Error('permission:denied');
  if (code === 'PGRST116' || status === 404) return new Error('not-found');
  if (code === 'PGRST301' || code === 'PGRST302' || status === 401
    || code === 'session_not_found' || code === 'refresh_token_not_found') return new Error('auth:required');
  if (code === 'invalid_credentials' || code === 'user_banned' || code === 'email_not_confirmed') return new Error('auth:invalid');
  return new Error(code ? `db:${code.replace(/[^\w-]/g, '')}` : fallback);
}

export function authFailure(value: unknown): string {
  const code = errorFor(value, 'auth:invalid').message;
  return code.startsWith('db:') ? 'auth:invalid' : code;
}

export async function successful<T extends { error: unknown }>(request: PromiseLike<T>): Promise<T> {
  try {
    const result = await request;
    if (result.error) throw result.error;
    return result;
  } catch (error) { throw errorFor(error); }
}

export async function checked<T>(request: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  return (await successful(request)).data;
}

export async function readRows(request: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  return rows(await checked(request));
}

export async function readRow(request: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row | null> {
  const data = await checked(request);
  return data === null ? null : row(data);
}

export async function readAll(
  page: (first: number, last: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Row[]> {
  const result: Row[] = [];
  for (let first = 0; ; first += PAGE_SIZE) {
    const batch = await readRows(page(first, first + PAGE_SIZE - 1));
    result.push(...batch);
    if (batch.length < PAGE_SIZE) return result;
  }
}

export function required(value: Row | null): Row {
  if (!value) throw new Error('not-found');
  return value;
}
