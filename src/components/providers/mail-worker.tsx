'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js (new-mail notifications, replaces the old app's worker) on every page.
 * It never asks for notification permission; that is a separate, user-triggered step.
 * Render once in the root layout.
 */
export function MailWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* unsupported or blocked: the app works without it */
    });
  }, []);
  return null;
}
