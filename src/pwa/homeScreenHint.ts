/**
 * Detects whether the Home Screen install hint is needed on iOS.
 *
 * On iOS, Web Push only works for web apps added to the Home Screen, so the
 * hint must appear before the notification permission request (Requirement 3.4).
 */

/** iPhone, iPod, or iPad user agent. iPadOS 13+ may report as Macintosh with touch. */
function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return true;
  return navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1;
}

/** Non-Safari iOS browsers embed these tokens in the user agent. */
const OTHER_IOS_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\//;

/** True on iOS Safari, excluding Chrome, Firefox, Edge, and Opera on iOS. */
export function isIosSafari(): boolean {
  if (!isIosDevice()) return false;
  return !OTHER_IOS_BROWSER.test(navigator.userAgent);
}

/** True when the app runs as an installed Home Screen app. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }
  // Safari on iOS exposes the legacy flag instead of the display-mode media query.
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** True when the Home Screen hint should be shown: iOS Safari outside the installed app. */
export function needsHomeScreenHint(): boolean {
  return isIosSafari() && !isStandalone();
}
