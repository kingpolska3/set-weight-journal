/** Ustawienia sekcji „Na dzisiejszy trening” pod ćwiczeniami — lokalnie + sync w chmurze (przez ui_prefs). */

import { loadUiPrefs, saveUiPrefs } from "@/lib/ui-prefs";

const TIPS_ENABLED_KEY = "tips-enabled-v1";
const TIPS_STAMP_KEY = "tips-enabled-updated-v1";

/** Event: zmiana globalnego włącznika podpowiedzi (ta sama karta / inne urządzenia). */
export const TIPS_ENABLED_CHANGED = "tips-enabled-changed";

export function getTipsUpdatedAt(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(TIPS_STAMP_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setTipsUpdatedAt(iso: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIPS_STAMP_KEY, iso);
  } catch {
    /* ignore */
  }
}

/** Domyślnie włączone. Preferuje lokalny klucz, potem ui_prefs (po sync z chmury). */
export function loadTipsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(TIPS_ENABLED_KEY);
    if (raw !== null) return JSON.parse(raw) === true;
    const fromUi = loadUiPrefs().tipsEnabled;
    if (typeof fromUi === "boolean") return fromUi;
    return true;
  } catch {
    return true;
  }
}

export function saveTipsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIPS_ENABLED_KEY, JSON.stringify(enabled));
    const prefs = loadUiPrefs();
    saveUiPrefs({
      ...prefs,
      tipsEnabled: enabled,
      updatedAt: new Date().toISOString(),
    });
    setTipsUpdatedAt(new Date().toISOString());
    window.dispatchEvent(new CustomEvent(TIPS_ENABLED_CHANGED, { detail: enabled }));
  } catch {
    /* ignore */
  }
}
