// When the inbox shows the "Turn on notifications" banner. No JSX: tested directly in Node.
import type { PushEnv, PushState } from "./phone-notifications.ts";

type Store = PushEnv["storage"];
const dismissedKey = (userId: string) =>
  `ffmail-notify-banner-dismissed.${userId}`;

/** Did this user close the banner on this device? */
export function isBannerDismissed(storage: Store, userId: string): boolean {
  try {
    return storage?.getItem(dismissedKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function dismissBanner(storage: Store, userId: string): void {
  try {
    storage?.setItem(dismissedKey(userId), "1");
  } catch {
    /* storage unavailable: hidden until reload */
  }
}

/**
 * What the banner offers: the button, help (install the app first, or unblock after the
 * user just said no), or nothing. Someone who blocked notifications earlier is left alone.
 */
export function bannerKind(
  state: PushState | null,
  opts: { dismissed: boolean; tried: boolean },
): "enable" | "install" | "denied" | null {
  if (opts.dismissed) return null;
  if (state === "off") return "enable";
  if (state === "install") return "install";
  return state === "denied" && opts.tried ? "denied" : null;
}
