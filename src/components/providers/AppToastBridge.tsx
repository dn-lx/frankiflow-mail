'use client';

import { useContext, useEffect } from 'react';
import { useToast } from '../ui/Toast';
import { ToastSinkContext } from './AppProvider';

/**
 * Lets AppProvider (which sits above the ToastProvider) show toasts, e.g. when a settings save
 * fails. Render once inside <ToastProvider>.
 */
export function AppToastBridge() {
  const sink = useContext(ToastSinkContext);
  const toast = useToast();
  useEffect(() => {
    if (!sink) return;
    sink.current = toast;
    return () => {
      if (sink.current === toast) sink.current = null;
    };
  }, [sink, toast]);
  return null;
}
