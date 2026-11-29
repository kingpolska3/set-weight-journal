/** Ustawienia sekcji „Na dzisiejszy trening” pod ćwiczeniami. */

const TIPS_ENABLED_KEY = "tips-enabled-v1";

/** Event: zmiana globalnego włącznika podpowiedzi (ta sama karta / inne urządzenia). */
export const TIPS_ENABLED_CHANGED = "tips-enabled-changed";

/** Domyślnie włączone. */
export function loadTipsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = window.localStorage.getItem(TIPS_ENABLED_KEY);
    if (val === null) return true;
    return JSON.parse(val) === true;
  } catch {
    return true;
  }
}

export function saveTipsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIPS_ENABLED_KEY, JSON.stringify(enabled));
    window.dispatchEvent(new CustomEvent(TIPS_ENABLED_CHANGED, { detail: enabled }));
  } catch {
    /* ignore */
  }
}
