import { roundToGymEquipment, detectEquipmentType } from "@/lib/gymWeights";
export type SetEntry = {
  reps: number;
  weight: number;
  note?: string;
  warmup?: boolean;
  restSec?: number;
  /** Seria na czas (np. deska, spacer farmera) – wtedy reps = 0. */
  timeSec?: number;
  prevTimeSec?: number;
  /** Podpowiedzi z poprzedniego treningu (tylko podświetlenie w polach). */
  prevReps?: number;
  prevWeight?: number;
};

export type Exercise = {
  id: string;
  name: string;
  sets: SetEntry[];
  /** Cel z planu trenera – tylko podgląd w UI (coach). */
  coachRange?: string;
  coachRest?: string;
  /** Uwagi trenera z planu – tylko podgląd w UI (coach). */
  coachNote?: string;
};
export type Session = {
  date: string; // YYYY-MM-DD
  exercises: Exercise[];
  note?: string;
  photo?: string;
  /** Dzień oznaczony jako „Bez treningu”. */
  rest?: boolean;
  /** Dzień oznaczony jako „Deload” – trening na ok. 50% dla regeneracji. */
  deload?: boolean;
  /** Stoper treningu – ISO timestampy startu i końca. */
  startTime?: string;
  endTime?: string;
  /** Zapisany czas trwania treningu w sekundach. */
  durationSec?: number;
  /** ISO timestamp ostatniej zmiany – używany przy synchronizacji z chmurą. */
  updatedAt?: string;
};

export type Template = {
  id: string;
  name: string;
  exercises: {
    name: string;
    sets: SetEntry[];
    /** Pola z planu trenera – widoczne po starcie szablonu w Treningu. */
    coachRange?: string;
    coachRest?: string;
    coachNote?: string;
  }[];
};

const KEY = "trening-dziennik-v1";
const TEMPLATE_KEY = "trening-szablony-v1";

const FRESH_KEY = "trening-czysty-start-v1";
export const EXAMPLE_TEMPLATE: Template = {
  id: "przyklad",
  name: "Przykładowy szablon (możesz usunąć)",
  exercises: [
    { name: "Wyciskanie sztangi na ławce płaskiej", sets: [{ reps: 0, weight: 0 }, { reps: 0, weight: 0 }, { reps: 0, weight: 0 }] },
    { name: "Wiosłowanie sztangą", sets: [{ reps: 0, weight: 0 }, { reps: 0, weight: 0 }, { reps: 0, weight: 0 }] },
  ],
};

/**
 * Jednorazowa migracja lokalna na urządzeniu.
 * NIE czyści chmury – na nowym telefonie po zalogowaniu dane mają się POBRAĆ z konta.
 */
export function ensureFreshStart() {
  if (typeof window === "undefined") return;
  try {
    if (window.localStorage.getItem(FRESH_KEY)) return;
    // Tylko lokalny marker – bez kasowania historii i bez CLOUD_WIPE_PENDING
    window.localStorage.setItem(FRESH_KEY, new Date().toISOString());
  } catch {
    /* brak dostępu do pamięci */
  }
}

const PLAN_KEY = "trening-rozklad-v1";

export type WeekPlan = Record<number, string>;

export const DEFAULT_DAY_PLAN: WeekPlan = {
  0: "...",
  1: "...",
  2: "...",
  3: "...",
  4: "...",
  5: "...",
  6: "...",
};

/** Zapisany (edytowalny) rozkład tygodnia. */
export function loadPlan(): WeekPlan {
  if (typeof window === "undefined") return { ...DEFAULT_DAY_PLAN };
  try {
    const raw = window.localStorage.getItem(PLAN_KEY);
    if (!raw) return { ...DEFAULT_DAY_PLAN };
    const parsed = JSON.parse(raw) as WeekPlan;
    return { ...DEFAULT_DAY_PLAN, ...parsed };
  } catch {
    return { ...DEFAULT_DAY_PLAN };
  }
}

export function savePlan(plan: WeekPlan) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
  } catch {
    /* quota */
  }
}

/** Zgodność wstecz – domyślny rozkład. */
export const DAY_PLAN = DEFAULT_DAY_PLAN;

export const DAY_NAMES = [
  "Niedziela",
  "Poniedziałek",
  "Wtorek",
  "Środa",
  "Czwartek",
  "Piątek",
  "Sobota",
];

export function todayISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function formatDatePL(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return `${DAY_NAMES[d.getDay()]}, ${d.toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;
}

export function shortDatePL(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" });
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(a + "T00:00:00").getTime();
  const db = new Date(b + "T00:00:00").getTime();
  return Math.round((db - da) / 86400000);
}

export function planForDate(iso: string, plan?: WeekPlan): string {
  const d = new Date(iso + "T00:00:00");
  return (plan ?? loadPlan())[d.getDay()] ?? "";
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function loadSessions(): Session[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Session[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: Session[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(sessions));
  } catch {
    /* quota */
  }
}

export function loadTemplates(): Template[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEMPLATE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Template[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTemplates(list: Template[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEMPLATE_KEY, JSON.stringify(list));
  } catch {
    /* quota */
  }
}

/** Serie robocze (bez rozgrzewkowych) – podstawa wszystkich statystyk. */
export function workingSets(sets: SetEntry[]): SetEntry[] {
  const working = sets.filter((s) => !s.warmup);
  return working.length > 0 ? working : [];
}

/** Serie już realnie zapisane (powtórzenia+ciężar albo czas). Prefill 0×0 się nie liczy. */
export function filledWorkingSets(sets: SetEntry[]): SetEntry[] {
  return workingSets(sets).filter(
    (s) => ((s.reps || 0) > 0 && (s.weight || 0) > 0) || (s.timeSec || 0) > 0,
  );
}

/** Objętość tylko z już zapisanych serii; opcjonalnie pierwsze `limit` z poprzedniego razu. */
export function filledVolume(sets: SetEntry[], name?: string, limit?: number): number {
  let list = filledWorkingSets(sets);
  if (limit != null) list = list.slice(0, Math.max(0, limit));
  const base = list.reduce((sum, s) => {
    if ((s.timeSec || 0) > 0) return sum + (s.weight || 0) * ((s.timeSec || 0) / 30);
    return sum + (s.reps || 0) * (s.weight || 0);
  }, 0);
  return base * unilateralFactor(name);
}

export function filledTopWeight(sets: SetEntry[], limit?: number): number {
  let list = filledWorkingSets(sets);
  if (limit != null) list = list.slice(0, Math.max(0, limit));
  return list.reduce((m, s) => Math.max(m, s.weight || 0), 0);
}

export function filledTotalReps(sets: SetEntry[], limit?: number): number {
  let list = filledWorkingSets(sets);
  if (limit != null) list = list.slice(0, Math.max(0, limit));
  return list.reduce((m, s) => m + (s.reps || 0), 0);
}

/** Ćwiczenia jednostronne – powtórzenia wpisywane na jedną stronę, więc objętość ×2. */
export function unilateralFactor(name?: string): number {
  const n = (name ?? "").toLowerCase();
  return /jednor(ą|a)cz|jednon(ó|o)(ż|z)/.test(n) ? 2 : 1;
}

export function volume(sets: SetEntry[], name?: string): number {
  const base = workingSets(sets).reduce(
    (sum, s) => sum + (s.reps || 0) * (s.weight || 0),
    0,
  );
  return base * unilateralFactor(name);
}

export function topWeight(sets: SetEntry[]): number {
  return workingSets(sets).reduce((m, s) => Math.max(m, s.weight || 0), 0);
}

export function totalReps(sets: SetEntry[]): number {
  return workingSets(sets).reduce((m, s) => m + (s.reps || 0), 0);
}

/** Estymowany 1RM – Epley. */
export function epley(reps: number, weight: number): number {
  if (!reps || !weight) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

/** Estymowany 1RM – Brzycki. */
export function brzycki(reps: number, weight: number): number {
  if (!reps || !weight || reps >= 37) return 0;
  if (reps === 1) return weight;
  return weight * (36 / (37 - reps));
}

/** Najlepszy estymowany 1RM w ćwiczeniu (średnia Epley/Brzycki z najlepszej serii). */
export function best1RM(sets: SetEntry[]): number {
  return workingSets(sets).reduce((m, s) => {
    const e = epley(s.reps, s.weight);
    const b = brzycki(s.reps, s.weight);
    const val = b > 0 ? (e + b) / 2 : e;
    return Math.max(m, val);
  }, 0);
}

/** 1RM tylko z już zapisanych serii (opcjonalnie pierwsze `limit`). */
export function filledBest1RM(sets: SetEntry[], limit?: number): number {
  let list = filledWorkingSets(sets);
  if (limit != null) list = list.slice(0, Math.max(0, limit));
  return list.reduce((m, s) => {
    const e = epley(s.reps, s.weight);
    const b = brzycki(s.reps, s.weight);
    const val = b > 0 ? (e + b) / 2 : e;
    return Math.max(m, val);
  }, 0);
}

export type ExerciseStat = {
  date: string;
  sets: SetEntry[];
  volume: number;
  top: number;
  reps: number;
  e1rm: number;
};

export function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

/** Sesja normalnego treningu (nie rest / nie deload). */
export function isNormalTrainingSession(s: Session): boolean {
  return !s.rest && !s.deload;
}

/** Wszystkie wystąpienia ćwiczenia posortowane rosnąco po dacie.
 *  domyślnie pomija dni rest/deload – do wykresów przekaż { includeAll: true }. */
export function exerciseHistory(
  sessions: Session[],
  name: string,
  opts?: { includeAll?: boolean },
): ExerciseStat[] {
  const norm = normalizeName(name);
  if (!norm) return [];
  const includeAll = opts?.includeAll === true;
  const out: ExerciseStat[] = [];
  for (const s of sessions) {
    if (!includeAll && !isNormalTrainingSession(s)) continue;
    for (const ex of s.exercises) {
      if (normalizeName(ex.name) !== norm) continue;
      if (workingSets(ex.sets).length === 0) continue;
      out.push({
        date: s.date,
        sets: ex.sets,
        volume: volume(ex.sets, ex.name),
        top: topWeight(ex.sets),
        reps: totalReps(ex.sets),
        e1rm: best1RM(ex.sets),
      });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function previousExercise(
  sessions: Session[],
  date: string,
  name: string,
  opts?: { includeAll?: boolean },
): { session: Session; exercise: Exercise } | null {
  const norm = normalizeName(name);
  const includeAll = opts?.includeAll === true;
  const earlier = sessions
    .filter((s) => s.date < date && (includeAll || isNormalTrainingSession(s)))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const s of earlier) {
    const ex = s.exercises.find(
      (e) => normalizeName(e.name) === norm && workingSets(e.sets).length > 0,
    );
    if (ex) return { session: s, exercise: ex };
  }
  return null;
}

export type Progress = {
  volumePct: number;
  weightPct: number;
  repsPct: number;
  e1rmPct: number;
  prevDate: string;
};

function pct(now: number, before: number) {
  return before === 0 ? (now > 0 ? 100 : 0) : ((now - before) / before) * 100;
}

export function computeProgress(
  sessions: Session[],
  date: string,
  exercise: Exercise,
): Progress | null {
  const prev = previousExercise(sessions, date, exercise.name);
  if (!prev) return null;

  const done = filledWorkingSets(exercise.sets);
  if (done.length === 0) return null;

  // Porównuj tylko tyle serii, ile już dziś zapisano – progres rośnie stopniowo
  const n = done.length;
  const nowVol = filledVolume(exercise.sets, exercise.name);
  const baseVol = filledVolume(prev.exercise.sets, exercise.name, n);
  const nowTop = filledTopWeight(exercise.sets);
  const baseTop = filledTopWeight(prev.exercise.sets, n);
  const nowReps = filledTotalReps(exercise.sets);
  const baseReps = filledTotalReps(prev.exercise.sets, n);
  const nowE1 = filledBest1RM(exercise.sets);
  const baseE1 = filledBest1RM(prev.exercise.sets, n);

  return {
    volumePct: pct(nowVol, baseVol),
    weightPct: pct(nowTop, baseTop),
    repsPct: pct(nowReps, baseReps),
    e1rmPct: pct(nowE1, baseE1),
    prevDate: prev.session.date,
  };
}

export type BestWindow = {
  days: number;
  volume: number;
  weight: number;
  e1rm: number;
  date: string | null;
};

/** Najlepszy wynik w oknie ostatnich N dni (przed bieżącą datą). */
export function bestInWindow(
  sessions: Session[],
  date: string,
  name: string,
  days: number,
): BestWindow {
  const hist = exerciseHistory(sessions, name).filter(
    (h) => h.date < date && daysBetween(h.date, date) <= days,
  );
  let best: BestWindow = { days, volume: 0, weight: 0, e1rm: 0, date: null };
  for (const h of hist) {
    if (h.e1rm > best.e1rm) best = { ...best, e1rm: h.e1rm, date: h.date };
    best = {
      ...best,
      volume: Math.max(best.volume, h.volume),
      weight: Math.max(best.weight, h.top),
    };
  }
  return best;
}

export type PRFlags = {
  weight: boolean;
  reps: boolean;
  volume: boolean;
  e1rm: boolean;
  any: boolean;
};

/** Rekord: pobicie najlepszego wyniku ze wszystkich wcześniejszych treningów. */
export function prFlags(sessions: Session[], date: string, exercise: Exercise): PRFlags {
  const hist = exerciseHistory(sessions, exercise.name).filter((h) => h.date < date);
  const cur = {
    weight: topWeight(exercise.sets),
    reps: totalReps(exercise.sets),
    volume: volume(exercise.sets, exercise.name),
    e1rm: best1RM(exercise.sets),
  };
  if (hist.length === 0 || cur.volume === 0) {
    return { weight: false, reps: false, volume: false, e1rm: false, any: false };
  }
  const max = hist.reduce(
    (m, h) => ({
      weight: Math.max(m.weight, h.top),
      reps: Math.max(m.reps, h.reps),
      volume: Math.max(m.volume, h.volume),
      e1rm: Math.max(m.e1rm, h.e1rm),
    }),
    { weight: 0, reps: 0, volume: 0, e1rm: 0 },
  );
  const flags = {
    weight: cur.weight > max.weight,
    reps: cur.reps > max.reps,
    volume: cur.volume > max.volume,
    e1rm: cur.e1rm > max.e1rm + 0.01,
  };
  return { ...flags, any: flags.weight || flags.reps || flags.volume || flags.e1rm };
}

export type Suggestion = { tone: "up" | "warn" | "info"; text: string };

function roundStep(w: number) {
  return Math.round(w * 2) / 2;
}

/** Charakterystyka ćwiczenia – decyduje o zakresie powtórzeń i skoku ciężaru. */
export type ExerciseProfile = {
  kind: "wyciskanie" | "przysiad/martwy ciąg" | "wiosłowanie/podciąganie" | "maszyna/wyciąg" | "izolacja" | "brzuch";
  repRange: [number, number];
  /** Minimalny sensowny skok ciężaru w kg. */
  step: number;
  unilateral: boolean;
};

const has = (n: string, ...words: string[]) => words.some((w) => n.includes(w));

export function exerciseProfile(name: string): ExerciseProfile {
  const n = name.toLowerCase();
  const unilateral = has(n, "jednorącz", "jednonóż", "single-arm", "single arm", "1-arm");

  // Smith – jak sztanga
  if (has(n, "smith")) {
    if (has(n, "przysiad", "hack", "wypychanie", "hip thrust", "wyprost bioder"))
      return { kind: "przysiad/martwy ciąg", repRange: [6, 10], step: 5, unilateral };
    if (has(n, "wyciskanie", "ława", "ławka", "military", "ohp", "decline", "skośn", "płask", "press"))
      return { kind: "wyciskanie", repRange: [6, 10], step: 2.5, unilateral };
  }

  // Brzuch / core
  if (
    has(
      n,
      "brzuch",
      "spięcia",
      "plank",
      "deska",
      "allahy",
      "nogi w zwisie",
      "russian",
      "crunch",
      "sit-up",
      "sit up",
      "mountain climber",
      "ab wheel",
      "roller",
      "vacuum",
    )
  )
    return { kind: "brzuch", repRange: [12, 20], step: 2.5, unilateral };

  // Łydki
  if (has(n, "łydk", "lydk", "calf", "wspięcia na palce", "wspiecia na palce"))
    return { kind: "izolacja", repRange: [12, 20], step: 5, unilateral };

  // Barki – izolacje wyżej powtórzeń; military/OHP łapie wyciskanie niżej
  if (
    has(n, "wznosy", "side raise", "lateral raise", "front raise", "face pull", "odwodzenie", "rotacja zewnętrzna", "rotacja wewnętrzna") &&
    !has(n, "wyciskanie", "military", "ohp")
  )
    return { kind: "izolacja", repRange: [12, 15], step: 1, unilateral };

  // Biceps / triceps izolacje
  if (
    has(
      n,
      "uginanie przedramion",
      "uginanie ramion",
      "biceps",
      "młotkowe",
      "hammer curl",
      "curl",
      "prostowanie ramion",
      "triceps",
      "kickback",
      "pushdown",
      "francuskie",
      "skull",
    ) &&
    !has(n, "wyciskanie", "podciąganie", "wiosłowanie")
  )
    return { kind: "izolacja", repRange: [10, 15], step: 1, unilateral };

  // Rozpiętki / fly – izolacja klatki
  if (has(n, "rozpiętk", "rozpietk", "fly", "flies", "pec deck", "butterfly", "crossover"))
    return { kind: "izolacja", repRange: [10, 15], step: 2.5, unilateral };

  // Ciężkie ruchy nóg / tył
  if (
    has(
      n,
      "przysiad",
      "martwy",
      "hack",
      "wykrok",
      "suwnic",
      "wypychanie",
      "leg press",
      "hip thrust",
      "wyprost bioder",
      "rumuński",
      "good morning",
      "split squat",
      "bułgarsk",
      "bulgarsk",
    )
  )
    return { kind: "przysiad/martwy ciąg", repRange: [6, 10], step: 5, unilateral };

  // Maszyny nóg izolowane
  if (has(n, "prostowanie nóg", "uginanie nóg", "leg extension", "leg curl", "adductor", "abductor", "przywodz", "odwodz"))
    return { kind: "maszyna/wyciąg", repRange: [10, 15], step: 2.5, unilateral };

  // Wyciskania
  if (
    has(
      n,
      "wyciskanie",
      "bench press",
      "ława",
      "ławka",
      "military",
      "ohp",
      "overhead press",
      "pompki",
      "push-up",
      "push up",
      "dip",
      "dipy",
      "floor press",
    )
  )
    return { kind: "wyciskanie", repRange: [6, 10], step: 2.5, unilateral };

  // Plecy – ciągi
  if (
    has(
      n,
      "wiosłowanie",
      "podciąganie",
      "ściąganie",
      "przyciąganie",
      "pulldown",
      "pull-up",
      "pull up",
      "chin-up",
      "chin up",
      "row",
      "penlay",
      "seal row",
      "pullover",
    )
  )
    return { kind: "wiosłowanie/podciąganie", repRange: [8, 12], step: 2.5, unilateral };

  // Wyciąg / maszyna ogólnie (po konkretnych regułach)
  if (has(n, "wyciąg", "brama", "bram", "cable", "maszyn", "machine"))
    return { kind: "maszyna/wyciąg", repRange: [10, 15], step: 2.5, unilateral };

  return { kind: "izolacja", repRange: [10, 15], step: 2.5, unilateral };
}

/** Czy tekst zakresu wygląda na automatyczny (nie ręczny z planu). */
export function isAutoRepRange(raw?: string): boolean {
  if (!raw?.trim()) return true;
  const t = raw.trim().replace(/-/g, "–").replace(/\s/g, "");
  return ["6–10", "8–12", "10–15", "12–15", "12–20"].includes(t);
}

/**
 * Podpowiedzi na dzisiejszy trening.
 * Bazuje na ostatniej sesji + (opcjonalnie) tym, co już wpisano dziś.
 * Jedna główna akcja + max 1–2 wskazówki.
 */
export function nextSessionSuggestions(
  sessions: Session[],
  date: string,
  name: string,
  repRange?: [number, number],
  /** Serie już wpisane dziś – pozwala dać feedback na żywo. */
  todaySets?: SetEntry[],
): Suggestion[] {
  // Tylko normalne treningi (bez deload / rest) – deload nie ustala planu na zwykły dzień
  const hist = exerciseHistory(sessions, name).filter((h) => h.date < date);
  const last = hist[hist.length - 1];
  if (!last) return [];

  const prof = exerciseProfile(name);
  const [lo, hi] = repRange ?? prof.repRange;
  const eqType = detectEquipmentType(name);
  const step =
    eqType === "cable_stack"
      ? Math.max(prof.step, 3.75)
      : eqType === "dumbbells"
        ? Math.max(prof.step, 2)
        : prof.step;

  const lastSets = workingSets(last.sets);
  const lastCount = lastSets.length;
  if (lastCount === 0) return [];

  const lastMinReps = Math.min(...lastSets.map((s) => s.reps || 0));
  const lastMaxReps = Math.max(...lastSets.map((s) => s.reps || 0));
  const lastTop = last.top;
  const perSide = prof.unilateral ? " (na stronę)" : "";
  const lastAllAtTop = lastSets.every((s) => (s.reps || 0) >= hi);

  // Co już jest dziś
  const todayWorking = todaySets ? workingSets(todaySets) : [];
  const todayFilled = todayWorking.filter(
    (s) => (s.reps || 0) > 0 && (s.weight || 0) > 0,
  );
  const hasToday = todayFilled.length > 0;
  const todayTop = hasToday ? Math.max(...todayFilled.map((s) => s.weight || 0)) : 0;
  const todayMinReps = hasToday
    ? Math.min(...todayFilled.map((s) => s.reps || 0))
    : 0;
  const todayCount = todayFilled.length;

  const out: Suggestion[] = [];

  // ——— PLAN Z POPRZEDNIEGO TRENINGU ———
  let planText = "";
  let planTone: Suggestion["tone"] = "info";
  let plannedWeight = lastTop;
  let plannedReps = lastMinReps;
  let plannedSets = lastCount;

  if (lastAllAtTop) {
    plannedWeight = roundToGymEquipment(lastTop + step, eqType);
    plannedReps = lo;
    plannedSets = lastCount;
    planTone = "up";
    planText = `Dziś postaraj się zrobić: ${plannedSets}×${plannedReps}@${plannedWeight} kg${perSide} (ostatnio górne powtórzenia – czas na +ciężar).`;
  } else if (lastMinReps < lo) {
    plannedWeight = roundToGymEquipment(Math.max(0, lastTop - step), eqType);
    plannedReps = lo;
    plannedSets = Math.max(lastCount, 3);
    planTone = "warn";
    planText = `Dziś postaraj się zrobić: ${plannedSets}×${plannedReps}–${hi}@${plannedWeight} kg${perSide} (ostatnio ${lastMinReps} powt. poniżej celu).`;
  } else if (lastMaxReps >= hi && lastMinReps < hi) {
    plannedWeight = lastTop;
    plannedReps = hi;
    plannedSets = lastCount;
    planTone = "info";
    planText = `Dziś postaraj się zrobić: wyrównaj do ${plannedSets}×${hi}@${plannedWeight} kg${perSide}, potem +${step} kg.`;
  } else {
    plannedWeight = lastTop;
    plannedReps = Math.min(lastMinReps + 1, hi);
    plannedSets = lastCount;
    planTone = "info";
    planText = `Dziś postaraj się zrobić: ${plannedSets}×${plannedReps}@${plannedWeight} kg${perSide}.`;
  }

  // ——— FEEDBACK NA ŻYWO, GDY SĄ JUŻ SERIE DZIŚ ———
  if (hasToday) {
    const weightUp = todayTop > lastTop + 0.05;
    const weightSame = Math.abs(todayTop - lastTop) < 0.05;
    const weightDown = todayTop < lastTop - 0.05;
    const bigJump = todayTop >= lastTop * 1.4 && lastTop > 0;
    const lastVol = lastSets.reduce(
      (a, s) => a + (s.reps || 0) * (s.weight || 0),
      0,
    );
    const todayVol = todayFilled.reduce(
      (a, s) => a + (s.reps || 0) * (s.weight || 0),
      0,
    );
    const allSetsDone = todayCount >= plannedSets && todayCount >= lastCount;
    const repsUp = todayMinReps > lastMinReps;
    const repsSame = todayMinReps === lastMinReps;
    const repsDown = todayMinReps < lastMinReps;

    // Gdy wszystkie (lub więcej) serie jak ostatnio są już wpisane → podsumowanie vs ostatni raz
    if (allSetsDone) {
      if (weightUp && todayMinReps >= lastMinReps) {
        out.push({
          tone: "up",
          text: `Serie wykonane lepiej niż ostatnio (ciężar ${lastTop} → ${todayTop} kg) – tak trzymaj!`,
        });
      } else if (weightUp && todayMinReps < lastMinReps) {
        out.push({
          tone: "info",
          text: `Wyższy ciężar niż ostatnio (${todayTop} kg), ale mniej powtórzeń w najsłabszej serii (${todayMinReps} vs ${lastMinReps}). Na kolejny raz spróbuj utrzymać powtórzenia.`,
        });
      } else if (weightSame && repsUp) {
        out.push({
          tone: "up",
          text: `Te same obciążenie, więcej powtórzeń niż ostatnio (${lastMinReps} → ${todayMinReps}) – solidny progres, tak trzymaj!`,
        });
      } else if (weightSame && todayMinReps >= hi) {
        const nextW = roundToGymEquipment(todayTop + step, eqType);
        out.push({
          tone: "up",
          text: `Serie domknięte na górze powtórzeń przy ${todayTop} kg – tak trzymaj! Następnym razem: ${todayCount}×${lo}@${nextW} kg${perSide}.`,
        });
      } else if (weightSame && repsSame && todayVol >= lastVol * 0.98) {
        out.push({
          tone: "up",
          text: `Serie na podobnym poziomie co ostatnio – równo i czysto. Tak trzymaj!`,
        });
      } else if (weightDown && todayMinReps > lastMinReps) {
        out.push({
          tone: "info",
          text: `Lżejszy ciężar, ale więcej powtórzeń. Jeśli to nie świadomy deload – następnym razem wróć bliżej ${lastTop} kg.`,
        });
      } else if (weightDown) {
        out.push({
          tone: "warn",
          text: `Dziś słabiej niż ostatnio (${todayTop} kg vs ${lastTop} kg). Okej, jeśli to regeneracja – w przeciwnym razie celuj z powrotem w ${lastTop} kg.`,
        });
      } else if (repsDown && weightSame) {
        out.push({
          tone: "warn",
          text: `Mniej powtórzeń niż ostatnio przy tym samym ciężarze (${todayMinReps} vs ${lastMinReps}). Następnym razem spróbuj wrócić do ${lastMinReps}+.`,
        });
      } else if (todayVol > lastVol * 1.05) {
        out.push({
          tone: "up",
          text: `Większa objętość niż ostatnio – serie wykonane lepiej, tak trzymaj!`,
        });
      } else if (todayVol < lastVol * 0.9) {
        out.push({
          tone: "warn",
          text: `Mniejsza objętość niż ostatnio. Jeśli forma spadła – zejdź lekko z ciężarem i domknij powtórzenia.`,
        });
      } else {
        out.push({
          tone: "info",
          text: `Serie zapisane. Porównanie z ostatnim razem: ${lastTop} kg / min. ${lastMinReps} powt. → dziś ${todayTop} kg / min. ${todayMinReps} powt.`,
        });
      }
    } else if (bigJump) {
      out.push({
        tone: "up",
        text: `Duży skok ciężaru (${lastTop} → ${todayTop} kg). Trzymaj technikę; domknij pozostałe serie.`,
      });
    } else if (weightUp && todayMinReps >= lo) {
      out.push({
        tone: "up",
        text: `Lepszy ciężar niż ostatnio (${lastTop} → ${todayTop} kg) przy min. ${todayMinReps} powt. – tak trzymaj, dokończ serie!`,
      });
    } else if (weightUp && todayMinReps < lo) {
      out.push({
        tone: "warn",
        text: `Ciężar wyższy (${todayTop} kg), ale mało powtórzeń w serii (${todayMinReps}). Rozważ ${roundToGymEquipment(todayTop - step, eqType)} kg i więcej powtórzeń.`,
      });
    } else if (weightSame && todayMinReps >= plannedReps) {
      out.push({
        tone: "up",
        text: `Idziesz dobrze względem ostatniego razu. Dokończ pozostałe serie na ≥${plannedReps}@${todayTop} kg.`,
      });
    } else if (weightSame) {
      out.push({
        tone: "info",
        text: `Dziś postaraj się zrobić: pozostałe serie ≥${plannedReps} powt. @ ${todayTop} kg.`,
      });
    } else if (weightDown) {
      out.push({
        tone: "warn",
        text: `Dziś lżej niż ostatnio (${todayTop} vs ${lastTop} kg). Jeśli to nie deload – wróć do ${lastTop} kg.`,
      });
    }

    // Mało serii dziś
    if (todayCount < 3 && prof.kind !== "brzuch" && !allSetsDone) {
      out.push({
        tone: "info",
        text: `Masz ${todayCount} ${todayCount === 1 ? "serię" : "serie"} – lepiej 3–4 serie robocze.`,
      });
    }
  } else {
    // Brak dzisiejszych serii – pokaż sam plan
    out.push({ tone: planTone, text: planText });

    // Dodatkowe wskazówki tylko gdy nie ma jeszcze dzisiejszych danych

    if (lastCount < 3 && prof.kind !== "brzuch") {
      out.push({
        tone: "info",
        text: `Ostatnio tylko ${lastCount} ${lastCount === 1 ? "seria" : "serie"} – celuj w 3–4 serie robocze.`,
      });
    }
  }

  // Regresja długoterminowa – zawsze warto ostrzec
  const tail = hist.slice(-4);
  let streak = 0;
  for (let i = tail.length - 1; i > 0; i--) {
    const a = tail[i];
    const b = tail[i - 1];
    if (a && b && a.volume < b.volume && a.e1rm <= b.e1rm) streak++;
    else break;
  }
  if (streak >= 3 && out.length < 3) {
    out.push({
      tone: "warn",
      text: `${streak} treningi z regresją z rzędu – rozważ deload (~${roundToGymEquipment(lastTop * 0.9, eqType)} kg) albo zmianę wariantu.`,
    });
  }

  return out.slice(0, 3);
}

export type DaySummary = {
  volume: number;
  prevVolume: number;
  /** Dzisiejsza objętość do porównania (to samo co volume przy progresywnym zliczaniu). */
  compareVolume: number;
  pct: number | null;
  prCount: number;
  improved: number;
  exercises: number;
  sets: number;
  prevDate: string | null;
  planName: string;
};

/** Suma objętości całej sesji (z uwzględnieniem ćwiczeń jednostronnych). */
export function sessionVolume(session: Session): number {
  return session.exercises.reduce((sum, ex) => sum + volume(ex.sets, ex.name), 0);
}

/** Ostatnia wcześniejsza sesja o tej samej nazwie z rozkładu tygodnia. */
export function previousSameTypeSession(
  sessions: Session[],
  date: string,
  plan?: WeekPlan,
): Session | null {
  const p = plan ?? loadPlan();
  const target = planForDate(date, p);
  return (
    sessions
      .filter(
        (s) =>
          s.date < date &&
          !s.rest &&
          !s.deload &&
          planForDate(s.date, p) === target &&
          sessionVolume(s) > 0,
      )
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null
  );
}

export function daySummary(sessions: Session[], date: string, plan?: WeekPlan): DaySummary {
  try {
    const p = plan ?? loadPlan();
    const session = sessions.find((s) => s.date === date);
    const exercises = session?.exercises ?? [];
    let vol = 0;
    let baseVol = 0;
    let prCount = 0;
    let improved = 0;
    let sets = 0;
    let matchedPrev = false;

    for (const ex of exercises) {
      const done = filledWorkingSets(ex.sets);
      if (done.length === 0) continue;

      const nowV = filledVolume(ex.sets, ex.name);
      vol += nowV;
      sets += done.length;

      const prev = previousExercise(sessions, date, ex.name);
      if (prev) {
        matchedPrev = true;
        const prevV = filledVolume(prev.exercise.sets, ex.name, done.length);
        baseVol += prevV;
        if (nowV > prevV) improved++;
      }

      try {
        if (prFlags(sessions, date, ex).any) prCount++;
      } catch {
        /* ignore PR calc errors */
      }
    }

    const noCompare = Boolean(session?.rest || session?.deload);
    const prevSession = noCompare ? null : previousSameTypeSession(sessions, date, p);

    const pct =
      noCompare || !matchedPrev || baseVol <= 0
        ? null
        : ((vol - baseVol) / baseVol) * 100;

    return {
      volume: vol,
      prevVolume: baseVol,
      compareVolume: vol,
      pct,
      prCount,
      improved,
      exercises: exercises.filter((ex) => filledWorkingSets(ex.sets).length > 0).length,
      sets,
      prevDate: prevSession?.date ?? null,
      planName: planForDate(date, p),
    };
  } catch {
    return {
      volume: 0,
      prevVolume: 0,
      compareVolume: 0,
      pct: null,
      prCount: 0,
      improved: 0,
      exercises: 0,
      sets: 0,
      prevDate: null,
      planName: "",
    };
  }
}

/** Lista unikalnych nazw ćwiczeń (najczęstsze najpierw). */
export function allExerciseNames(sessions: Session[]): string[] {
  const map = new Map<string, { name: string; count: number }>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const key = normalizeName(ex.name);
      if (!key) continue;
      const cur = map.get(key);
      if (cur) cur.count++;
      else map.set(key, { name: ex.name.trim(), count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count).map((v) => v.name);
}

/** Zmniejsza zdjęcie z galerii i zwraca data URL. */
export function fileToCompressedDataUrl(file: File, max = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read error"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("image error"));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("no ctx"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- Eksport / import ---------- */

export function sessionsToCSV(sessions: Session[]): string {
  const rows = [
    ["data", "cwiczenie", "seria", "typ", "powtorzenia", "ciezar_kg", "notatka"],
  ];
  for (const s of [...sessions].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const ex of s.exercises) {
      ex.sets.forEach((set, i) => {
        rows.push([
          s.date,
          ex.name,
          String(i + 1),
          set.warmup ? "warmup" : "robocza",
          String(set.reps ?? ""),
          String(set.weight ?? ""),
          set.note ?? "",
        ]);
      });
    }
  }
  return rows
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function downloadFile(name: string, content: string, type: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const SEED_EXERCISES: { name: string; sets: SetEntry[] }[] = [
  {
    name: "Ława płaska – wyciskanie sztangą",
    sets: [
      { reps: 4, weight: 87.5 },
      { reps: 8, weight: 77.5 },
      { reps: 8, weight: 77.5 },
    ],
  },
  {
    name: "Wiosłowanie jednorącz",
    sets: [
      { reps: 10, weight: 50 },
      { reps: 8, weight: 60 },
      { reps: 10, weight: 50 },
    ],
  },
  {
    name: "Rozpiętki butterfly",
    sets: [
      { reps: 10, weight: 75 },
      { reps: 10, weight: 67.5 },
      { reps: 7, weight: 67.5, note: "dropset x2 do odcinki" },
    ],
  },
  {
    name: "Ściąganie wyciągu górnego – chwyt neutralny",
    sets: [
      { reps: 10, weight: 60 },
      { reps: 10, weight: 60 },
      { reps: 10, weight: 60 },
    ],
  },
  {
    name: "Ława dodatnia – wyciskanie sztangą",
    sets: [
      { reps: 9, weight: 60 },
      { reps: 9, weight: 60 },
      { reps: 6, weight: 50 },
    ],
  },
  {
    name: "Ściąganie na ramionach",
    sets: [
      { reps: 10, weight: 67.5 },
      { reps: 10, weight: 67.5 },
      { reps: 10, weight: 67.5 },
    ],
  },
];

export type SummaryLine = {
  text: string;
  tone: "good" | "bad" | "info";
  /** Opcjonalna etykieta sekcji (np. „Progres”, „Rekordy”). */
  label?: string;
};

/** Główne grupy mięśniowe do analizy obciążenia. */
export type MuscleGroup =
  | "klatka"
  | "plecy"
  | "barki"
  | "biceps"
  | "triceps"
  | "nogi"
  | "pośladki"
  | "brzuch"
  | "łydki"
  | "przedramiona"
  | "cardio";

const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  klatka: "Klatka",
  plecy: "Plecy",
  barki: "Barki",
  biceps: "Biceps",
  triceps: "Triceps",
  nogi: "Nogi",
  pośladki: "Pośladki",
  brzuch: "Brzuch",
  łydki: "Łydki",
  przedramiona: "Przedramiona",
  cardio: "Cardio",
};

/**
 * Mapowanie nazwy ćwiczenia → grupy mięśniowe (wagi względne 0–1).
 * Suma wag nie musi być 1 – normalizujemy przy agregacji.
 */
export function musclesForExercise(name: string): Partial<Record<MuscleGroup, number>> {
  const n = name.toLowerCase();
  const has = (...ws: string[]) => ws.some((w) => n.includes(w));

  if (has("rower", "bieg", "bieżni", "elipty", "cardio", "skakan", "orbiter"))
    return { cardio: 1 };
  if (has("brzuch", "plank", "deska", "allah", "crunch", "spinanie", "spięcia", "russian"))
    return { brzuch: 1 };
  if (has("łydk", "wspięcia")) return { łydki: 1 };

  // Nogi / pośladki
  if (has("przysiad", "squat", "hack", "wypychanie nóg", "leg press"))
    return { nogi: 0.7, pośladki: 0.3 };
  if (has("martwy", "deadlift", "rumuński", "rdl"))
    return { nogi: 0.4, pośladki: 0.35, plecy: 0.25 };
  if (has("wykrok", "lunge", "split squat", "bułgarsk", "goblet"))
    return { nogi: 0.55, pośladki: 0.45 };
  if (has("prostowanie nóg", "leg extension")) return { nogi: 1 };
  if (has("uginanie nóg", "leg curl", "uda")) return { nogi: 1 };
  if (has("hip thrust", "glute", "poślad")) return { pośladki: 0.85, nogi: 0.15 };
  if (has("suwnica", "adduk", "przywodz", "odwodz")) return { nogi: 0.7, pośladki: 0.3 };

  // Klatka
  if (has("wyciskanie", "bench", "ław", "pompki", "push-up", "klat", "rozpięt", "butterfly", "pec")) {
    if (has("bark", "military", "ohp", "nad głow", "arnold"))
      return { barki: 0.7, triceps: 0.3 };
    return { klatka: 0.7, triceps: 0.2, barki: 0.1 };
  }

  // Barki
  if (has("wznos", "lateral", "face pull", "opress", "ohp", "military", "arnold", "bark"))
    return { barki: 0.85, triceps: 0.15 };
  if (has("szrugs", "kaptur")) return { barki: 0.6, plecy: 0.4 };

  // Plecy
  if (has("wiosłow", "podciągan", "ściągan", "pull", "lat", "przyciągan", "pendlay", "t-bar"))
    return { plecy: 0.75, biceps: 0.25 };
  if (has("hiper", "prostowan", "good morning")) return { plecy: 0.6, pośladki: 0.4 };

  // Ramiona
  if (has("biceps", "uginanie", "curl", "młotk", "młot ")) return { biceps: 0.9, przedramiona: 0.1 };
  if (has("triceps", "prostowanie rą", "francusk", "kickback", "wąskim"))
    return { triceps: 1 };
  if (has("przedram", "nadgarst", "farmer")) return { przedramiona: 1 };

  // Fallback wg profilu ruchu
  const prof = exerciseProfile(name);
  if (prof.kind === "wyciskanie") return { klatka: 0.55, barki: 0.25, triceps: 0.2 };
  if (prof.kind === "wiosłowanie/podciąganie") return { plecy: 0.7, biceps: 0.3 };
  if (prof.kind === "przysiad/martwy ciąg") return { nogi: 0.55, pośladki: 0.3, plecy: 0.15 };
  if (prof.kind === "brzuch") return { brzuch: 1 };
  return { barki: 0.3, plecy: 0.3, nogi: 0.2, klatka: 0.2 };
}

export type MuscleLoad = {
  group: MuscleGroup;
  label: string;
  volume: number;
  sets: number;
  share: number; // 0–1
};

/** Rozkład objętości i serii po grupach mięśniowych w sesji. */
export function analyzeMuscleLoad(session: Session): MuscleLoad[] {
  const acc = new Map<MuscleGroup, { volume: number; sets: number }>();
  for (const ex of session.exercises) {
    const sets = workingSets(ex.sets);
    if (!sets.length) continue;
    const vol = volume(ex.sets, ex.name);
    const map = musclesForExercise(ex.name);
    const weightSum = Object.values(map).reduce((a, b) => a + (b || 0), 0) || 1;
    for (const [g, w] of Object.entries(map) as [MuscleGroup, number][]) {
      const share = (w || 0) / weightSum;
      const cur = acc.get(g) ?? { volume: 0, sets: 0 };
      cur.volume += vol * share;
      cur.sets += sets.length * share;
      acc.set(g, cur);
    }
  }
  const totalVol = [...acc.values()].reduce((a, b) => a + b.volume, 0) || 1;
  return [...acc.entries()]
    .map(([group, v]) => ({
      group,
      label: MUSCLE_LABEL[group],
      volume: v.volume,
      sets: v.sets,
      share: v.volume / totalVol,
    }))
    .filter((x) => x.share >= 0.03 || x.sets >= 1)
    .sort((a, b) => b.volume - a.volume);
}

/**
 * Inteligentne podsumowanie dnia.
 * Werdykt → objętość → rekordy → obciążenie mięśni → rekomendacje.
 */
export function daySummaryInsights(
  sessions: Session[],
  date: string,
  plan?: WeekPlan,
): SummaryLine[] {
  try {
    const p = plan ?? loadPlan();
    const session = sessions.find((s) => s.date === date);
    const lines: SummaryLine[] = [];

    if (session?.rest) {
      return [
        {
          label: "Werdykt",
          text: "Dzień bez treningu – celowa regeneracja, nie wpływa na porównania progresu.",
          tone: "info",
        },
      ];
    }
    if (session?.deload) {
      const vol = sessionVolume(session);
      return [
        {
          label: "Werdykt",
          text: `Deload: ${Math.round(vol)} kg w ${session.exercises.length} ćwiczeniach – duży zapas w seriach, bez gonienia rekordów.`,
          tone: "info",
        },
      ];
    }
    if (!session || session.exercises.length === 0) {
      return [
        {
          text: "Brak zapisanych ćwiczeń – dodaj serie, a tu pojawi się podsumowanie.",
          tone: "info",
        },
      ];
    }

    const filled = session.exercises.filter((e) => filledWorkingSets(e.sets).length > 0);
    if (filled.length === 0) {
      return [
        {
          text: "Ćwiczenia są na liście, ale bez zapisanych serii – uzupełnij powtórzenia i ciężary.",
          tone: "info",
        },
      ];
    }

    const s = daySummary(sessions, date, p);
    const prevSession = previousSameTypeSession(sessions, date, p);
    const planLabel = s.planName || "trening";
    const volKg = Math.round(s.volume);

    // Per-exercise
    const prNames: string[] = [];
    type ExA = {
      name: string;
      pct: number | null;
      topNow: number;
      topPrev: number;
      pr: boolean;
      weightUp: boolean;
    };
    const analyses: ExA[] = [];

    for (const ex of filled) {
      const name = (ex.name || "Ćwiczenie").trim();
      const done = filledWorkingSets(ex.sets);
      const nowVol = filledVolume(ex.sets, ex.name);
      const topNow = filledTopWeight(ex.sets);
      const prev = previousExercise(sessions, date, ex.name);
      const prevVol = prev ? filledVolume(prev.exercise.sets, ex.name, done.length) : 0;
      const topPrev = prev ? filledTopWeight(prev.exercise.sets, done.length) : 0;
      let pr = false;
      try {
        pr = prFlags(sessions, date, ex).any;
      } catch {
        pr = false;
      }
      if (pr) prNames.push(name);
      const pct = prevVol > 0 ? ((nowVol - prevVol) / prevVol) * 100 : null;
      analyses.push({
        name,
        pct,
        topNow,
        topPrev,
        pr,
        weightUp: topNow > topPrev + 0.05,
      });
    }

    // Werdykt
    let verdictTone: SummaryLine["tone"] = "info";
    let verdict: string;
    if (s.pct == null) {
      verdict = `Sesja „${planLabel}”: ${volKg} kg w ${s.sets} seriach – baza do kolejnych porównań.`;
    } else if (s.pct >= 5) {
      verdict = `Solidna sesja „${planLabel}”: ${volKg} kg, o ${s.pct.toFixed(0)}% więcej niż poprzednio${
        prNames[0] ? `, rekord: ${prNames[0]}` : ""
      }.`;
      verdictTone = "good";
    } else if (s.pct > -10) {
      verdict = `Sesja „${planLabel}”: ${volKg} kg, ok. ${Math.abs(s.pct).toFixed(0)}% ${
        s.pct >= 0 ? "powyżej" : "poniżej"
      } poprzedniego razu${prNames[0] ? ` – rekord: ${prNames[0]}` : ""}.`;
      verdictTone = prNames.length ? "good" : "info";
    } else if (s.pct > -20) {
      verdict = `Sesja „${planLabel}”: ${volKg} kg, o ${Math.abs(s.pct).toFixed(0)}% mniej niż ostatnio – lekki spadek objętości.`;
    } else {
      verdict = `Sesja „${planLabel}”: ${volKg} kg, o ${Math.abs(s.pct).toFixed(0)}% mniej niż poprzednio – wyraźnie lżejsza objętość.`;
      verdictTone = "bad";
    }
    lines.push({ label: "Werdykt", text: verdict, tone: verdictTone });

    if (s.pct != null && prevSession && s.prevVolume > 0) {
      const diff = Math.round(s.volume - s.prevVolume);
      lines.push({
        label: "Objętość",
        text: `${volKg.toLocaleString("pl-PL")} kg · ${s.sets} serii · ${s.exercises} ćw. vs ${shortDatePL(
          prevSession.date,
        )}: ${s.pct >= 0 ? "+" : ""}${s.pct.toFixed(1)}% (${diff >= 0 ? "+" : "−"}${Math.abs(diff).toLocaleString("pl-PL")} kg).`,
        tone: s.pct >= 5 ? "good" : s.pct <= -20 ? "bad" : "info",
      });
    }

    if (prNames.length > 0) {
      lines.push({
        label: "Rekordy",
        text: `${prNames.length}× PR: ${prNames.slice(0, 4).join(", ")}${prNames.length > 4 ? "…" : ""}.`,
        tone: "good",
      });
    }

    let attentionLeft = verdictTone === "bad" ? 1 : 2;
    const drops = analyses
      .filter((a) => a.pct != null && a.pct <= -10)
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));

    for (const d of drops.slice(0, 1)) {
      if (d.pr || d.weightUp) {
        lines.push({
          label: "Forma",
          text: `${d.name}: więcej ciężaru (${d.topPrev}→${d.topNow} kg), mniejsza objętość – wymiana powtórzeń na obciążenie.`,
          tone: "info",
        });
      } else if (attentionLeft > 0 && (d.pct ?? 0) <= -20) {
        lines.push({
          label: "Uwaga",
          text: `${d.name}: objętość ${Math.abs(d.pct!).toFixed(0)}% niższa – dopnij powtórzenia albo zejdź 5–10% z obciążenia.`,
          tone: "bad",
        });
        attentionLeft -= 1;
      } else {
        lines.push({
          label: "Forma",
          text: `${d.name}: lekko niższa objętość (${d.pct!.toFixed(0)}%) względem ostatniego razu.`,
          tone: "info",
        });
      }
    }

    // Muscle load – safe
    let load: MuscleLoad[] = [];
    try {
      load = analyzeMuscleLoad(session);
    } catch {
      load = [];
    }
    if (load.length > 0) {
      const top3 = load.slice(0, 3);
      const shareSum = Math.round(top3.reduce((a, m) => a + m.share, 0) * 100);
      lines.push({
        label: "Obciążenie mięśni",
        text: `Głównie: ${top3
          .map((m) => `${m.label} ${Math.round(m.share * 100)}%`)
          .join(" · ")} (${shareSum}% sesji).`,
        tone: "info",
      });
    }

    // Week push/pull
    try {
      const d0 = new Date(date + "T12:00:00");
      const day = (d0.getDay() + 6) % 7;
      d0.setDate(d0.getDate() - day);
      const weekStart = d0.toISOString().slice(0, 10);
      const weekSessions = sessions.filter(
        (s) => s.date >= weekStart && s.date <= date && !s.rest && !s.deload,
      );
      let push = 0;
      let pull = 0;
      for (const wsess of weekSessions) {
        for (const m of analyzeMuscleLoad(wsess)) {
          if (m.group === "klatka" || m.group === "barki" || m.group === "triceps") push += m.volume;
          if (m.group === "plecy" || m.group === "biceps") pull += m.volume;
        }
      }
      const pp = push + pull;
      if (pp > 0) {
        const pushPct = Math.round((push / pp) * 100);
        const pullPct = 100 - pushPct;
        if (weekSessions.length >= 2 && (pushPct >= 75 || pullPct >= 75) && attentionLeft > 0) {
          lines.push({
            label: "Balans",
            text: `W tym tygodniu push ${pushPct}% / pull ${pullPct}% – warto dopchnąć brakującą stronę.`,
            tone: "bad",
          });
          attentionLeft -= 1;
        } else {
          lines.push({
            label: "Balans",
            text: `Tydzień: push ${pushPct}% / pull ${pullPct}%${
              weekSessions.length === 1 ? " (jedna sesja – normalne w splicie)." : "."
            }`,
            tone: "info",
          });
        }
      }

      const weekHasCore = weekSessions.some((wsess) =>
        analyzeMuscleLoad(wsess).some((m) => m.group === "brzuch" && m.sets >= 2),
      );
      const sessionHasCore = load.some((m) => m.group === "brzuch" && m.sets >= 2);

      if (session.durationSec && session.durationSec >= 60) {
        const mins = Math.round(session.durationSec / 60);
        const dens = mins > 0 ? Math.round(s.volume / mins) : 0;
        lines.push({
          label: "Czas",
          text: `${mins} min · ${dens} kg/min.`,
          tone: "info",
        });
      }

      const recs: string[] = [];
      const hardDrop = analyses.find((a) => a.pct != null && a.pct <= -20 && !a.pr && !a.weightUp);
      if (hardDrop) {
        recs.push(
          `Przy ${hardDrop.name} rozważ −1 serię albo −5–10% ciężaru i domknięcie powtórzeń.`,
        );
      }
      if (!weekHasCore && !sessionHasCore && s.sets >= 12) {
        recs.push("W tym tygodniu brak pracy core – 2–3 serie deski lub spięć domkną stabilizację.");
      }
      if (recs.length === 0 && s.pct != null && s.pct >= 0) {
        recs.push(
          "Double progression: górny zakres powtórzeń we wszystkich seriach → najmniejszy skok ciężaru.",
        );
      }
      if (recs.length > 0) {
        lines.push({
          label: "Rekomendacje",
          text: recs
            .slice(0, 2)
            .map((r, i) => `${i + 1}. ${r}`)
            .join(" "),
          tone: hardDrop ? "bad" : "info",
        });
      }
    } catch {
      /* balans / czas / recs opcjonalne */
    }

    return lines.slice(0, 8);
  } catch {
    return [
      {
        text: "Nie udało się zbudować podsumowania dla tej sesji.",
        tone: "info",
      },
    ];
  }
}

export function parseRepsOrTime(raw: string): { reps: number; timeSec?: number } {
  const t = raw.trim().toLowerCase().replace(",", ".");
  if (!t) return { reps: 0 };
  const colon = t.match(/^(\d+):(\d{1,2})$/);
  if (colon) return { reps: 0, timeSec: Number(colon[1]) * 60 + Number(colon[2]) };
  const min = t.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minut[ay]?|minutes?)(?![a-z])/);
  const sec = t.match(/(\d+)\s*(?:s|sek|sec|sekund[ay]?|seconds?)(?![a-z])/);
  if (min || sec) {
    const total = Math.round((min ? Number(min[1]) * 60 : 0) + (sec ? Number(sec[1]) : 0));
    return { reps: 0, timeSec: total };
  }
  const n = parseInt(t, 10);
  return { reps: Number.isFinite(n) && n > 0 ? n : 0 };
}

export function formatTime(sec: number): string {
  if (sec < 60) return `${sec} s`;
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Tekst powtórzeń/czasu do historii i podsumowań. */
export function formatRepsOrTime(s: { reps: number; timeSec?: number }): string {
  return s.timeSec ? formatTime(s.timeSec) : String(s.reps || 0);
}
