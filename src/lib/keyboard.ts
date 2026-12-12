import type { KeyboardEvent } from "react";

/**
 * True while an IME is composing (Japanese, Chinese, Korean, Vietnamese…).
 *
 * Pressing Enter to pick a candidate must never submit the surrounding form:
 * that sends half-converted text. `isComposing` is the standard signal, and
 * `keyCode === 229` is the legacy fallback some Safari builds still emit for
 * the keydown that starts a composition.
 *
 * See Modern Web Guidance "IME-safe enter-to-submit".
 */
export function isComposing(event: KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/**
 * True when Enter commits a single-line action: Enter, no Shift, and no active
 * IME composition. Use this for "send"/"add"/"save" handlers on textareas.
 */
export function isEnterCommit(event: KeyboardEvent): boolean {
  return event.key === "Enter" && !event.shiftKey && !isComposing(event);
}
