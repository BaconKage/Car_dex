/** Haptics. Android only for now: iPhones ignore the Vibration API. */
export const buzz = (pattern: number | number[]) => {
  // Browsers refuse, and complain, until the first tap.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate?.(pattern); } catch { /* not allowed yet */ }
};

export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
