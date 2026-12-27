'use client';

import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        params: {
          sitekey: string;
          callback?: (token: string) => void;
          'error-callback'?: (code?: string) => void;
          'expired-callback'?: () => void;
          'timeout-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export interface TurnstileWidgetProps {
  siteKey?: string;
  onTokenChange: (token: string | null) => void;
  resetTrigger?: number;
  contactEmail?: string;
}

export function TurnstileWidget({
  siteKey,
  onTokenChange,
  resetTrigger = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Initializing verification...');
  const [timedOut, setTimedOut] = useState<boolean>(false);

  // Missing site key handling (D5)
  const isDev = process.env.NODE_ENV !== 'production';

  useEffect(() => {
    if (!siteKey) {
      if (isDev) {
        setStatusMessage('Turnstile site key not configured in development.');
        // Allow form submission in dev when site key is not configured
        onTokenChange('dev-local-token');
      } else {
        setStatusMessage('Verification service is temporarily unavailable.');
        onTokenChange(null);
      }
      return;
    }

    let intervalId: NodeJS.Timeout | null = null;
    let timeoutId: NodeJS.Timeout | null = null;
    let isCancelled = false;

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile || widgetIdRef.current) return;

      try {
        const id = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'light',
          callback: (token: string) => {
            if (!isCancelled) {
              onTokenChange(token);
              setStatusMessage('Security verification complete.');
            }
          },
          'error-callback': () => {
            if (!isCancelled) {
              onTokenChange(null);
              setStatusMessage('Security verification failed. Please try again.');
            }
          },
          'expired-callback': () => {
            if (!isCancelled) {
              onTokenChange(null);
              setStatusMessage('Verification expired. Please verify again.');
            }
          },
          'timeout-callback': () => {
            if (!isCancelled) {
              onTokenChange(null);
              setStatusMessage('Verification timed out. Please try again.');
            }
          },
        });
        widgetIdRef.current = id;
        setStatusMessage('Verification ready.');
      } catch {
        onTokenChange(null);
        setStatusMessage('Could not initialize security verification.');
      }
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      // Poll for script up to 8 seconds (D11)
      intervalId = setInterval(() => {
        if (window.turnstile) {
          if (intervalId) clearInterval(intervalId);
          renderWidget();
        }
      }, 200);

      timeoutId = setTimeout(() => {
        if (intervalId) clearInterval(intervalId);
        if (!widgetIdRef.current) {
          setTimedOut(true);
          setStatusMessage('Security verification service timed out.');
        }
      }, 8000);
    }

    return () => {
      isCancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (timeoutId) clearTimeout(timeoutId);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, isDev, onTokenChange]);

  // Reset widget on resetTrigger change (D9, D11)
  useEffect(() => {
    if (resetTrigger > 0) {
      if (!siteKey && isDev) {
        onTokenChange('dev-local-token');
        setStatusMessage('Turnstile site key not configured in development.');
        return;
      }
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.reset(widgetIdRef.current);
          onTokenChange(null);
          setStatusMessage('Verification reset.');
        } catch {
          // ignore reset errors
        }
      }
    }
  }, [resetTrigger, onTokenChange, siteKey, isDev]);

  if (!siteKey) {
    if (isDev) {
      return (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-warn-bg text-warn-text text-xs rounded-btn border border-border"
        >
          Developer notice: Turnstile site key is not configured. Form verification is inactive in development.
        </div>
      );
    }
    return null;
  }

  if (timedOut) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="p-3 bg-surface text-slate text-xs rounded border border-border"
      >
        Security verification could not load. Please check your connection or reload the page.
      </div>
    );
  }

  return (
    <div
      aria-label="Security verification"
      className="my-3 min-h-[65px] flex flex-col justify-center"
      data-turnstile-container
    >
      <div ref={containerRef} />
      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>
    </div>
  );
}
