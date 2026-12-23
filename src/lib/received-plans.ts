import type { Client, PlanDay, PlanExercise, PlanSet } from "@/lib/trainer-plans";
import {
  loadPlan,
  loadSessions,
  loadTemplates,
  savePlan,
  saveSessions,
  saveTemplates,
  todayISO,
  uid,
  type Session,
  type SetEntry,
  type Template,
  type WeekPlan,
} from "@/lib/workout-store";

export type ReceivedPlan = {
  id: string;
  token?: string;
  name: string;
  receivedAt: string;
  trainingDays: string[];
  days: PlanDay[];
  sourceLabel?: string;
};

const KEY = "received-training-plans-v1";
const STAMP_KEY = "received-training-plans-updated-v1";

export const WEEKDAY_TO_JS: Record<string, number> = {
  Nd: 0,
  Pon: 1,
  Wt: 2,
  Śr: 3,
  Czw: 4,
  Pt: 5,
  Sob: 6,
};

/** Wyciąga klucz dnia (Pon…Nd) z weekday lub nazwy dnia planu. */
export function inferWeekdayKey(day: { weekday?: string; name?: string }): string | null {
  const wd = (day.weekday || "").trim();
  if (wd && wd in WEEKDAY_TO_JS) return wd;
  // np. "Śr" lub "Środa" w polu weekday
  for (const key of Object.keys(WEEKDAY_TO_JS)) {
    if (wd === key || wd.startsWith(key)) return key;
  }
  const raw = `${wd} ${day.name || ""}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const pairs: [RegExp, string][] = [
    [/niedziel|\bnd\b|sunday/, "Nd"],
    [/poniedzial|\bpon\b|monday/, "Pon"],
    [/wtorek|\bwt\b|tuesday/, "Wt"],
    [/srod|\bsr\b|wednesday/, "Śr"],
    [/czwart|\bczw\b|thursday/, "Czw"],
    [/piatek|\bpt\b|friday/, "Pt"],
    [/sobot|\bsob\b|saturday/, "Sob"],
  ];
  for (const [re, key] of pairs) {
    if (re.test(raw)) return key;
  }
  return null;
}


export function loadReceivedPlans(): ReceivedPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ReceivedPlan[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReceivedPlans(list: ReceivedPlan[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    localStorage.setItem(STAMP_KEY, new Date().toISOString());
  } catch {
    /* quota */
  }
}

export function getReceivedPlansUpdatedAt(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(STAMP_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setReceivedPlansUpdatedAt(iso: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STAMP_KEY, iso);
  } catch {
    /* ignore */
  }
}

export function upsertReceivedPlan(plan: ReceivedPlan): ReceivedPlan[] {
  const list = loadReceivedPlans().filter((p) => p.id !== plan.id);
  const next = [plan, ...list];
  saveReceivedPlans(next);
  return next;
}

export function removeReceivedPlan(id: string): ReceivedPlan[] {
  const next = loadReceivedPlans().filter((p) => p.id !== id);
  saveReceivedPlans(next);
  return next;
}

export function parseRestToSeconds(raw?: string): number | undefined {
  if (!raw?.trim()) return undefined;
  const t = raw.trim().toLowerCase().replace(",", ".");

  const colon = t.match(/^(\d+):(\d+)$/);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);

  const min = t.match(/(\d+(?:\.\d+)?)\s*min/);
  if (min?.[1]) return Math.round(parseFloat(min[1]) * 60);

  const sec = t.match(/(\d+)\s*(s|sek|sec)\b/);
  if (sec) return Number(sec[1]);

  const both = t.match(/(\d+(?:\.\d+)?)\s*min|(\d+)\s*(s|sek|sec)/g);
  if (both?.length) {
    for (const part of both) {
      const m = part.match(/(\d+(?:\.\d+)?)\s*min/);
      if (m?.[1]) return Math.round(parseFloat(m[1]) * 60);
      const s = part.match(/(\d+)\s*(s|sek|sec)/);
      if (s) return Number(s[1]);
    }
  }

  const only = t.match(/^(\d+(?:\.\d+)?)$/);
  if (only?.[1]) {
    const n = parseFloat(only[1]);
    return n >= 30 ? Math.round(n) : Math.round(n * 60);
  }

  return undefined;
}

function planSetToEntry(s: PlanSet): SetEntry {
  const repsRaw = (s.reps || "").trim().toLowerCase();
  const weight = Number(String(s.weight || "0").replace(",", ".")) || 0;

  const minMatch = repsRaw.match(/^(\d+(?:[.,]\d+)?)\s*min/);
  if (minMatch?.[1]) {
    const mins = parseFloat(minMatch[1].replace(",", "."));
    return { reps: 0, weight, timeSec: Math.round(mins * 60), warmup: !!s.warmup };
  }

  if (/^\d+:\d+$/.test(repsRaw)) {
    const [m, sec] = repsRaw.split(":").map(Number);
    return { reps: 0, weight, timeSec: (m || 0) * 60 + (sec || 0), warmup: !!s.warmup };
  }

  if (repsRaw.includes("s") || repsRaw.includes("sek")) {
    const n = parseInt(repsRaw, 10) || 0;
    return { reps: 0, weight, timeSec: n, warmup: !!s.warmup };
  }

  const range = repsRaw.match(/(\d+)\s*[–\-]\s*(\d+)/);
  const reps = range ? Number(range[2]) : parseInt(repsRaw, 10) || 0;
  return { reps, weight, warmup: !!s.warmup };
}

/** Serie z planu → wpisy treningu; puste reps uzupełnia `ex.range`. */
function exerciseSetsFromPlan(ex: PlanExercise): SetEntry[] {
  const restSec = parseRestToSeconds(ex.rest);
  const rangeHint = (ex.range || "").trim();
  const baseSets =
    ex.sets.length > 0
      ? ex.sets
      : [{ reps: rangeHint || "8-12", weight: "", warmup: false }];

  const sets = baseSets.map((s) => {
    const withRange: PlanSet = {
      ...s,
      reps: (s.reps || "").trim() || rangeHint || s.reps,
    };
    const entry = planSetToEntry(withRange);
    return restSec ? { ...entry, restSec } : entry;
  });

  const extra = [rangeHint ? `Zakres: ${rangeHint}` : "", ex.note?.trim() || ""]
    .filter(Boolean)
    .join(" · ");
  if (extra && sets.length) {
    const idx = sets.findIndex((s) => !s.warmup);
    const target = idx >= 0 ? idx : 0;
    const targetSet = sets[target];
    if (!targetSet) return sets;
    sets[target] = {
      ...targetSet,
      note: [targetSet.note, extra].filter(Boolean).join(" · "),
    };
  }
  return sets;
}

export function dayToTemplate(day: PlanDay, planName: string): Template {
  return {
    id: uid(),
    name: `${planName} · ${day.name}`,
    exercises: day.exercises.map((ex: PlanExercise) => {
      const coachRange = (ex.coachRange || ex.range || "").trim() || undefined;
      const coachRest = (ex.coachRest || ex.rest || "").trim() || undefined;
      const coachNote = (ex.coachNote || ex.note || "").trim() || undefined;
      return {
        name: ex.name,
        sets: exerciseSetsFromPlan(ex),
        ...(coachRange ? { coachRange } : {}),
        ...(coachRest ? { coachRest } : {}),
        ...(coachNote ? { coachNote } : {}),
      };
    }),
  };
}

/** Ćwiczenia dnia planu → ćwiczenia sesji (z polami trenera). */
export function planDayToSessionExercises(day: PlanDay): import("@/lib/workout-store").Exercise[] {
  return day.exercises.map((ex) => {
    const coachRange = (ex.coachRange || ex.range || "").trim() || undefined;
    const coachRest = (ex.coachRest || ex.rest || "").trim() || undefined;
    const coachNote = (ex.coachNote || ex.note || "").trim() || undefined;
    return {
      id: uid(),
      name: ex.name,
      sets: exerciseSetsFromPlan(ex),
      ...(coachRange ? { coachRange } : {}),
      ...(coachRest ? { coachRest } : {}),
      ...(coachNote ? { coachNote } : {}),
    };
  });
}

/** Start jednego dnia z otrzymanego planu na dziś (bez nadpisywania całego rozkładu). */
export function startReceivedDayToday(plan: ReceivedPlan, dayId: string): boolean {
  const day = plan.days.find((d) => d.id === dayId);
  if (!day || day.exercises.length === 0) return false;
  const date = todayISO();
  const session: Session = {
    date,
    exercises: planDayToSessionExercises(day),
    note: exNoteFromDay(day),
  };
  const all = loadSessions();
  const list = all.some((s) => s.date === date)
    ? all.map((s) =>
        s.date === date
          ? { ...session, note: s.note?.trim() ? s.note : session.note }
          : s,
      )
    : [...all, session];
  saveSessions(list.sort((a, b) => (a.date < b.date ? 1 : -1)));

  // Uzupełnij etykietę dnia w rozkładzie tygodnia (bez pełnej aktywacji planu)
  try {
    const week = loadPlan();
    const jsDay = new Date(date + "T12:00:00").getDay();
    const label = day.name?.trim() || inferWeekdayKey(day) || week[jsDay];
    if (label && label !== week[jsDay]) {
      savePlan({ ...week, [jsDay]: label });
    }
  } catch {
    /* ignore */
  }
  return true;
}

export function saveReceivedDayAsTemplate(plan: ReceivedPlan, dayId: string): Template | null {
  const day = plan.days.find((d) => d.id === dayId);
  if (!day || day.exercises.length === 0) return null;
  const tpl = dayToTemplate(day, plan.name);
  const templates = loadTemplates();
  const without = templates.filter((t) => t.name !== tpl.name);
  saveTemplates([tpl, ...without]);
  return tpl;
}

export function saveAllReceivedDaysAsTemplates(plan: ReceivedPlan): number {
  const days = plan.days.filter((d) => d.exercises.length > 0);
  if (!days.length) return 0;
  const prefix = `${plan.name} · `;
  const kept = loadTemplates().filter((t) => !t.name.startsWith(prefix));
  const fresh = days.map((d) => dayToTemplate(d, plan.name));
  saveTemplates([...fresh, ...kept]);
  return fresh.length;
}

export function buildWeekPlanFromReceived(plan: ReceivedPlan): WeekPlan {
  const next: WeekPlan = {
    0: "Rest day",
    1: "Rest day",
    2: "Rest day",
    3: "Rest day",
    4: "Rest day",
    5: "Rest day",
    6: "Rest day",
  };

  for (const day of plan.days) {
    const key = inferWeekdayKey(day);
    if (!key) continue;
    const js = WEEKDAY_TO_JS[key];
    if (js === undefined) continue;
    next[js] = day.name?.trim() || key;
  }

  // trainingDays z planu (np. ["Pon","Śr","Sob"]) – uzupełnij etykiety jeśli brak nazwy dnia
  for (const raw of plan.trainingDays || []) {
    const key = inferWeekdayKey({ weekday: raw, name: raw });
    if (!key) continue;
    const js = WEEKDAY_TO_JS[key];
    if (js === undefined) continue;
    if (!next[js] || next[js] === "Rest day") next[js] = raw.trim() || key;
  }

  return next;
}

export function activateReceivedPlan(plan: ReceivedPlan): {
  weekPlan: WeekPlan;
  todayFilled: boolean;
} {
  const weekPlan = buildWeekPlanFromReceived(plan);
  savePlan(weekPlan);

  const templates = loadTemplates();
  const fresh = plan.days
    .filter((d) => d.exercises.length > 0)
    .map((d) => dayToTemplate(d, plan.name));
  const prefix = `${plan.name} · `;
  const kept = templates.filter((t) => !t.name.startsWith(prefix));
  saveTemplates([...fresh, ...kept]);

  const today = todayISO();
  const jsDay = new Date(today + "T12:00:00").getDay();
  const todayLabel = weekPlan[jsDay] ?? "";
  const todayPlanDay =
    plan.days.find((d) => {
      const k = inferWeekdayKey(d);
      return k !== null && WEEKDAY_TO_JS[k] === jsDay;
    }) ||
    plan.days.find((d) => (d.name || "").trim() === todayLabel) ||
    plan.days.find((d) => todayLabel && (d.name || "").includes(todayLabel));

  let todayFilled = false;
  if (todayPlanDay && todayPlanDay.exercises.length > 0 && todayLabel !== "Rest day") {
    const session: Session = {
      date: today,
      exercises: planDayToSessionExercises(todayPlanDay),
      note: exNoteFromDay(todayPlanDay),
    };
    const all = loadSessions();
    const list = all.some((s) => s.date === today)
      ? all.map((s) => (s.date === today ? { ...session, note: s.note || exNoteFromDay(todayPlanDay) } : s))
      : [...all, session];
    saveSessions(list.sort((a, b) => (a.date < b.date ? 1 : -1)));
    todayFilled = true;
  }

  return { weekPlan, todayFilled };
}

function exNoteFromDay(day: PlanDay): string {
  return `Plan: ${day.name}`;
}

function cloneDays(days: PlanDay[] | undefined): PlanDay[] {
  return (days ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    weekday: d.weekday,
    exercises: (d.exercises ?? []).map((ex) => ({
      id: ex.id,
      name: ex.name,
      note: ex.note || ex.coachNote || "",
      rest: ex.rest || ex.coachRest || "",
      range: ex.range || ex.coachRange || "",
      coachNote: ex.coachNote || ex.note || "",
      coachRest: ex.coachRest || ex.rest || "",
      coachRange: ex.coachRange || ex.range || "",
      sets: (ex.sets ?? []).map((s) => ({
        reps: s.reps ?? "",
        weight: s.weight ?? "",
        warmup: Boolean(s.warmup),
        restSec: s.restSec,
        note: s.note,
      })),
    })),
  }));
}

export function clientToReceivedPlan(
  planId: string,
  data: Client,
  opts?: { token?: string; sourceLabel?: string; receivedAt?: string },
): ReceivedPlan {
  const days = cloneDays(data.days);
  const trainingDays =
    (data.trainingDays && data.trainingDays.length > 0
      ? data.trainingDays
      : days.map((d) => d.weekday || d.name).filter(Boolean)) ?? [];
  return {
    id: planId,
    ...(opts?.token !== undefined ? { token: opts.token } : {}),
    name: data.name || "Plan treningowy",
    receivedAt: opts?.receivedAt || new Date().toISOString(),
    trainingDays,
    days,
    ...(opts?.sourceLabel !== undefined ? { sourceLabel: opts.sourceLabel } : {}),
  };
}

/**
 * Pobiera publikacje od trenerów (plan_shares) i scala do lokalnych „Otrzymanych planów”.
 */
export async function pullPublishedPlansFromCloud(userId: string): Promise<ReceivedPlan[]> {
  const { fetchPublishedPlansForUser } = await import("@/lib/trainer-plans");
  const published = await fetchPublishedPlansForUser(userId);
  let list = loadReceivedPlans();
  for (const p of published) {
    const incoming = clientToReceivedPlan(p.id, p.data, {
      sourceLabel: "Aktualizacja od trenera",
      receivedAt: p.published_at,
    });
    const prev = list.find((x) => x.id === p.id);
    // nadpisz gdy publikacja nowsza lub brak lokalnie
    if (!prev || (p.published_at && p.published_at >= (prev.receivedAt || ""))) {
      list = [incoming, ...list.filter((x) => x.id !== p.id)];
    }
  }
  saveReceivedPlans(list);
  return list;
}



const BANNER_DISMISS_KEY = "received-plan-banner-dismissed-v1";

export function getDismissedPlanBannerIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BANNER_DISMISS_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as string[];
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export function dismissPlanBanner(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const set = new Set(getDismissedPlanBannerIds());
    set.add(id);
    localStorage.setItem(BANNER_DISMISS_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

/** Najnowszy otrzymany plan, którego banner nie został odrzucony */
export function getNewReceivedPlanForBanner(): ReceivedPlan | null {
  const list = loadReceivedPlans();
  if (!list.length) return null;
  const dismissed = new Set(getDismissedPlanBannerIds());
  for (const p of list) {
    if (!dismissed.has(p.id)) return p;
  }
  return null;
}

/** Dzień planu pasujący do dzisiejszego weekday (Pon/Wt/…) */
export function getTodayDayFromReceived(plan: ReceivedPlan): PlanDay | null {
  const jsDay = new Date().getDay();
  const days = plan.days || [];
  const byWeekday = days.find((d) => {
    const k = inferWeekdayKey(d);
    return k !== null && WEEKDAY_TO_JS[k] === jsDay && (d.exercises || []).length > 0;
  });
  if (byWeekday) return byWeekday;
  // fallback: pierwszy dzień z ćwiczeniami (gdy brak mapowania weekday)
  return days.find((d) => (d.exercises || []).length > 0) || null;
}
