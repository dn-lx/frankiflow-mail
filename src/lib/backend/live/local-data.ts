// Settings kept in the browser, and text/HTML conversion for templates.

import type { Template } from '../types.ts';
import { row, string, type Row } from './map.ts';

export function localSettingsKey(userId: string): string { return `ffmail.live.settings.v1:${userId}`; }

export function readLocalSettings(userId: string): Row {
  try { return row(JSON.parse(window.localStorage.getItem(localSettingsKey(userId)) || '{}')); }
  catch { return {}; }
}

function htmlFromText(text: string): string {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c)
    .replace(/\r?\n/g, '<br>');
}

export function textFromHtml(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
  template.content.querySelectorAll('p,div,li').forEach(element => element.append('\n'));
  return (template.content.textContent || '').trim();
}

export function templateFromRow(value: Row): Template {
  return { id: string(value.id), name: string(value.name), subject: string(value.subject),
    html: string(value.html_body) || htmlFromText(string(value.text_body)) };
}
