"use client";

import Script from "next/script";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  TURNSTILE_FAILED_MESSAGE,
  TURNSTILE_SITE_KEY,
  TURNSTILE_UNAVAILABLE_MESSAGE,
} from "@/constants/turnstile";

export type TurnstileWidgetHandle = {
  /** Clears the current token and re-renders a fresh challenge. */
  reset: () => void;
};

/**
 * The one Cloudflare Turnstile widget. Every public, unauthenticated form
 * (contact, institution request, guest survey response) renders this instead
 * of its own copy of the render/reset/error lifecycle.
 *
 * `onTokenChange` is called with the token on success and with `""` when the
 * challenge expires, errors, or is reset. The parent owns the token so it can
 * attach it to its own FormData.
 */
export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  {
    action: string;
    onTokenChange: (token: string) => void;
    className?: string;
  }
>(function TurnstileWidget({ action, onTokenChange, className }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    onTokenChange("");
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [onTokenChange]);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  const render = useCallback(() => {
    if (
      !TURNSTILE_SITE_KEY ||
      !window.turnstile ||
      !containerRef.current ||
      widgetIdRef.current
    ) {
      return;
    }

    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      action,
      size: "flexible",
      callback: (token) => {
        setError(null);
        onTokenChange(token);
      },
      "expired-callback": reset,
      // Do not reset from the error callback. If the production site key is
      // not valid for the current hostname, reset() produces an
      // error -> reset -> error loop and the widget visibly blinks forever.
      "error-callback": () => {
        onTokenChange("");
        setError(TURNSTILE_FAILED_MESSAGE);
      },
    });
  }, [action, onTokenChange, reset]);

  useEffect(() => {
    render();
  }, [render]);

  // Remove the widget on unmount (the guest confirmation swaps the form out).
  // Cloudflare keeps its own registry of rendered widgets; without this the
  // iframe would leak across "submit another response" cycles.
  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, []);

  if (!TURNSTILE_SITE_KEY) {
    return (
      <p className="text-sm text-amber-700 dark:text-amber-300" role="alert">
        {TURNSTILE_UNAVAILABLE_MESSAGE}
      </p>
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        className={className}
        aria-label="Security verification"
      />
      {error && (
        <div
          className="flex flex-wrap items-center justify-center gap-3 text-sm"
          role="alert"
        >
          <p className="text-red-600 dark:text-red-400">{error}</p>
          <button
            type="button"
            className="sb-button-soft min-h-9 px-3 py-1.5 text-sm"
            onClick={() => {
              setError(null);
              reset();
            }}
          >
            Try again
          </button>
        </div>
      )}
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={render}
        onError={() => setError(TURNSTILE_FAILED_MESSAGE)}
      />
    </>
  );
});
