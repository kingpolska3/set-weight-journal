/**
 * Preferencje UI synchronizowane między urządzeniami (zwinięte sekcje itd.).
 */
export type UiPrefs = {
  updatedAt: string;
  /** planClientId -> dayId -> true=zwinięty */
  collapsedPlanDays: Record<string, Record<string, boolean>>;
  /** inne panele: klucz -> zwinięty */
  collapsedPanels: Record<string, boolean>;
  /** data YYYY-MM-DD -> lista id zwiniętych ćwiczeń */
  collapsedExercises: Record<string, string[]>;
  /** Sekcja „Na dzisiejszy trening” pod ćwiczeniami (sync między urządzeniami). */
  tipsEnabled?: boolean;
};

const KEY = "trening-ui-prefs-v1";

export const DEFAULT_UI_PREFS: UiPrefs = {
  updatedAt: "",
  collapsedPlanDays: {},
  collapsedPanels: {},
  collapsedExercises: {},
};

export function loadUiPrefs(): UiPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_UI_PREFS, collapsedPlanDays: {}, collapsedPanels: {}, collapsedExercises: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS, collapsedPlanDays: {}, collapsedPanels: {}, collapsedExercises: {} };
    const p = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : "",
      collapsedPlanDays:
        p.collapsedPlanDays && typeof p.collapsedPlanDays === "object"
          ? p.collapsedPlanDays
          : {},
      collapsedPanels:
        p.collapsedPanels && typeof p.collapsedPanels === "object" ? p.collapsedPanels : {},
      collapsedExercises:
        p.collapsedExercises && typeof p.collapsedExercises === "object"
          ? p.collapsedExercises
          : {},
      ...(typeof p.tipsEnabled === "boolean" ? { tipsEnabled: p.tipsEnabled } : {}),
    };
  } catch {
    return { ...DEFAULT_UI_PREFS, collapsedPlanDays: {}, collapsedPanels: {}, collapsedExercises: {} };
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* quota */
  }
}

export function getCollapsedPlanDays(clientId: string): Record<string, boolean> {
  return loadUiPrefs().collapsedPlanDays[clientId] ?? {};
}

export function setCollapsedPlanDay(
  clientId: string,
  dayId: string,
  collapsed: boolean,
): UiPrefs {
  const prefs = loadUiPrefs();
  const forClient = { ...(prefs.collapsedPlanDays[clientId] ?? {}) };
  if (collapsed) forClient[dayId] = true;
  else delete forClient[dayId];
  const next: UiPrefs = {
    ...prefs,
    updatedAt: new Date().toISOString(),
    collapsedPlanDays: {
      ...prefs.collapsedPlanDays,
      [clientId]: forClient,
    },
  };
  saveUiPrefs(next);
  return next;
}

export function setCollapsedPanel(panelId: string, collapsed: boolean): UiPrefs {
  const prefs = loadUiPrefs();
  const panels = { ...prefs.collapsedPanels, [panelId]: collapsed };
  const next: UiPrefs = {
    ...prefs,
    updatedAt: new Date().toISOString(),
    collapsedPanels: panels,
  };
  saveUiPrefs(next);
  return next;
}

/**
 * Czy panel jest zwinięty.
 * Gdy brak zapisanego wyboru → `defaultCollapsed` (np. notatka domyślnie zwinięta).
 */
export function isPanelCollapsed(panelId: string, defaultCollapsed = false): boolean {
  const panels = loadUiPrefs().collapsedPanels;
  if (Object.prototype.hasOwnProperty.call(panels, panelId)) {
    return panels[panelId] === true;
  }
  return defaultCollapsed;
}

export function mergeUiPrefs(local: UiPrefs, cloud: UiPrefs | null | undefined): UiPrefs {
  if (!cloud) return local;
  const cAt = cloud.updatedAt || "";
  const lAt = local.updatedAt || "";
  if (cAt && (!lAt || cAt > lAt)) {
    return {
      updatedAt: cAt,
      collapsedPlanDays: cloud.collapsedPlanDays ?? {},
      collapsedPanels: cloud.collapsedPanels ?? {},
      collapsedExercises: cloud.collapsedExercises ?? {},
      ...(typeof cloud.tipsEnabled === "boolean"
        ? { tipsEnabled: cloud.tipsEnabled }
        : typeof local.tipsEnabled === "boolean"
          ? { tipsEnabled: local.tipsEnabled }
          : {}),
    };
  }
  // lokal nowszy – zachowaj tips z local jeśli jest
  if (typeof local.tipsEnabled === "boolean") {
    return { ...local, tipsEnabled: local.tipsEnabled };
  }
  if (typeof cloud.tipsEnabled === "boolean") {
    return { ...local, tipsEnabled: cloud.tipsEnabled };
  }
  return local;
}


export function getCollapsedExerciseIds(date: string): Set<string> {
  const list = loadUiPrefs().collapsedExercises[date] ?? [];
  return new Set(list);
}

export function setCollapsedExercise(date: string, exerciseId: string, collapsed: boolean): void {
  const prefs = loadUiPrefs();
  const set = new Set(prefs.collapsedExercises[date] ?? []);
  if (collapsed) set.add(exerciseId);
  else set.delete(exerciseId);
  const next: UiPrefs = {
    ...prefs,
    updatedAt: new Date().toISOString(),
    collapsedExercises: {
      ...prefs.collapsedExercises,
      [date]: [...set],
    },
  };
  saveUiPrefs(next);
}
