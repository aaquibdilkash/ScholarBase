/**
 * Cloudflare Turnstile configuration shared by the widgets and the server
 * verifiers.
 *
 * Action names are scoped per form so a token minted by one widget cannot be
 * replayed against another; keep these in sync with the `action` passed to
 * `window.turnstile.render`. The messages live here too so the client widget
 * and the server action report the same copy.
 */

export const INSTITUTION_TURNSTILE_ACTION = "institution-domain-request";
export const CONTACT_FORM_TURNSTILE_ACTION = "contact-form";
export const SURVEY_RESPONSE_TURNSTILE_ACTION = "survey-response";

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export const TURNSTILE_UNAVAILABLE_MESSAGE =
  "Security verification is temporarily unavailable. Please try again later.";
export const TURNSTILE_INCOMPLETE_MESSAGE =
  "Please complete the security check before submitting.";
export const TURNSTILE_FAILED_MESSAGE =
  "Security verification failed. Please try again.";
