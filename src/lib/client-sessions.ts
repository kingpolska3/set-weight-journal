import type { Client, PlanDay, PlanExercise, PlanSet } from "@/lib/trainer-plans";
import { supabase } from "@/integrations/supabase/client";
import {
  todayISO,
  uid,
  previousExercise,
  type Exercise,
  type Session,
  type SetEntry,
} from "@/lib/workout-store";

/** Jedna sesja treningowa zalogowana u konkretnego podopiecznego (przez trenera). */
export type ClientSession = {
  id: string;
  planId: string;
  clientName: string;
  date: string; // YYYY-MM-DD
  dayId?: string;
  dayName: string;
  exercises: Exercise[];
  note?: string;
  startedAt?: string; // ISO
  endedAt?: string; // ISO
  updatedAt?: string; // ISO – sync
  /** true = raport / trening wysłany przez podopiecznego (bez trenera na sali) */
  fromClient?: boolean;
};


function parseRestToSeconds(raw?: string): number | undefined {
  if (!raw?.trim()) return undefined;
  const s = raw.trim().toLowerCase().replace(",", ".");
  const colon = s.match(/^(\d+):(\d+)$/);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
  const min = s.match(/(\d+(?:\.\d+)?)\s*min/);
  if (min) return Math.round(parseFloat(min[1]) * 60);
  const sec = s.match(/(\d+)\s*s(ec)?/);
  if (sec) return Number(sec[1]);
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

const KEY = "trainer-client-sessions-v1";

const DRAFT_KEY = "trainer-client-session-drafts-v1";

type DraftMap = Record<string, ClientSession>;

function draftKey(planId: string, dayId?: string | null, sessionId?: string | null): string {
  if (sessionId) return `edit:${sessionId}`;
  return `live:${planId}:${dayId || "free"}`;
}

function loadDraftMap(): DraftMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as DraftMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveDraftMap(map: DraftMap) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
  } catch {
    /* quota */
  }
}

/** Zapis wersji roboczej (wyjście z treningu bez „Zapisz”). */
export function saveClientSessionDraft(
  session: ClientSession,
  opts?: { dayId?: string | null; sessionId?: string | null },
): void {
  const key = draftKey(session.planId, opts?.dayId ?? session.dayId, opts?.sessionId);
  const map = loadDraftMap();
  map[key] = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  saveDraftMap(map);
}

export function loadClientSessionDraft(
  planId: string,
  opts?: { dayId?: string | null; sessionId?: string | null },
): ClientSession | null {
  const key = draftKey(planId, opts?.dayId, opts?.sessionId);
  const s = loadDraftMap()[key];
  return s && s.planId ? s : null;
}

export function clearClientSessionDraft(
  planId: string,
  opts?: { dayId?: string | null; sessionId?: string | null },
): void {
  const key = draftKey(planId, opts?.dayId, opts?.sessionId);
  const map = loadDraftMap();
  if (!(key in map)) return;
  delete map[key];
  saveDraftMap(map);
}

export function hasClientSessionDraft(
  planId: string,
  opts?: { dayId?: string | null; sessionId?: string | null },
): boolean {
  return Boolean(loadClientSessionDraft(planId, opts));
}

/**
 * Wersja robocza „na żywo” jest świeża tylko w tym samym dniu kalendarzowym.
 * Stare drafty (np. z poprzedniego tygodnia) nie powinny blokować nowego Startu.
 * Edycja historii (sessionId) – zawsze uznajemy za świeżą, jeśli istnieje.
 */
export function isClientSessionDraftFresh(
  draft: ClientSession,
  opts?: { sessionId?: string | null },
): boolean {
  if (opts?.sessionId) return true;
  const today = todayISO();
  if (draft.date === today) return true;
  // draft bez daty – sprawdź updatedAt (max 12 h)
  if (!draft.date && draft.updatedAt) {
    const age = Date.now() - new Date(draft.updatedAt).getTime();
    return Number.isFinite(age) && age >= 0 && age < 12 * 60 * 60 * 1000;
  }
  return false;
}

/** Wczytaj draft tylko gdy jest świeży (albo to edycja sesji). */
export function loadFreshClientSessionDraft(
  planId: string,
  opts?: { dayId?: string | null; sessionId?: string | null },
): ClientSession | null {
  const d = loadClientSessionDraft(planId, opts);
  if (!d) return null;
  if (!isClientSessionDraftFresh(d, { sessionId: opts?.sessionId })) {
    // posprzątaj zaległy draft, żeby nie wracał przy kolejnym starcie
    clearClientSessionDraft(planId, opts);
    return null;
  }
  return d;
}



type Loose = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};
const db = supabase as unknown as Loose;

function loadAll(): ClientSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClientSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAll(list: ClientSession[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* quota */
  }
}

function sessionStamp(s: ClientSession): string {
  return s.updatedAt || s.endedAt || s.startedAt || `${s.date}T00:00:00.000Z`;
}

function mergeSessions(a: ClientSession[], b: ClientSession[]): ClientSession[] {
  const map = new Map<string, ClientSession>();
  for (const s of [...a, ...b]) {
    const prev = map.get(s.id);
    if (!prev) {
      map.set(s.id, s);
      continue;
    }
    map.set(s.id, sessionStamp(s) >= sessionStamp(prev) ? s : prev);
  }
  return [...map.values()].sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
}

function namesMatch(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  if (!a.trim() || !b.trim()) return false;
  return norm(a) === norm(b);
}

/**
 * Historia podopiecznego:
 * - sesje z planId
 * - raporty od klienta (fromClient) z tym samym planId lub pasującą nazwą
 */
export function loadClientSessions(planId: string, clientName?: string): ClientSession[] {
  const all = loadAll();
  const filtered = all.filter((s) => {
    if (s.planId === planId) return true;
    if (s.fromClient && clientName && namesMatch(s.clientName || "", clientName)) return true;
    return false;
  });
  // dedupe by id
  const map = new Map<string, ClientSession>();
  for (const s of filtered) map.set(s.id, s);
  return [...map.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function loadAllClientSessions(): ClientSession[] {
  return loadAll().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function saveClientSession(session: ClientSession): ClientSession[] {
  const stamped: ClientSession = {
    ...session,
    updatedAt: session.updatedAt || new Date().toISOString(),
  };
  if (!stamped.updatedAt || stamped.updatedAt === session.updatedAt) {
    // zawsze odśwież przy lokalnym zapisie, by inne urządzenie wzięło nowszą wersję
    stamped.updatedAt = new Date().toISOString();
  }
  const all = loadAll();
  const idx = all.findIndex((s) => s.id === stamped.id);
  const next =
    idx >= 0 ? all.map((s, i) => (i === idx ? stamped : s)) : [stamped, ...all];
  saveAll(next);
  return next.filter((s) => s.planId === stamped.planId);
}

export function removeClientSession(id: string): void {
  saveAll(loadAll().filter((s) => s.id !== id));
}

export function getClientSessionOnDate(
  planId: string,
  date: string,
): ClientSession | undefined {
  return loadAll().find((s) => s.planId === planId && s.date === date);
}

type CloudRow = {
  id: string;
  plan_id: string;
  owner_id: string;
  data: ClientSession;
};

function rowToSession(row: CloudRow): ClientSession {
  const d = row.data || ({} as ClientSession);
  return {
    ...d,
    id: d.id || row.id,
    planId: d.planId || row.plan_id,
  };
}


/** Wypycha lokalne sesje do chmury (brakujące lub nowsze). */
async function pushClientSessionsToCloud(
  userId: string,
  sessions: ClientSession[],
  cloudIds: Map<string, string>, // id -> stamp
): Promise<void> {
  const toPush = sessions.filter((s) => {
    if (!s.id || !s.planId) return false;
    const cs = cloudIds.get(s.id);
    return !cs || sessionStamp(s) > cs;
  });
  if (!toPush.length) return;

  // upsert partiami po 20
  for (let i = 0; i < toPush.length; i += 20) {
    const chunk = toPush.slice(i, i + 20);
    const { error } = await db.from("trainer_client_sessions").upsert(
      chunk.map((s) => ({
        id: s.id,
        plan_id: s.planId,
        owner_id: userId,
        data: { ...s, updatedAt: sessionStamp(s) },
        updated_at: sessionStamp(s),
      })),
      { onConflict: "id" },
    );
    if (error) throw error;
  }
}

export async function syncClientSessionsFromCloud(
  planId: string,
  opts?: { ownerId?: string | null; clientName?: string },
): Promise<ClientSession[]> {
  const { data, error } = await db
    .from("trainer_client_sessions")
    .select("id, plan_id, owner_id, data")
    .eq("plan_id", planId);

  if (error) throw error;

  let cloud = ((data ?? []) as CloudRow[]).map(rowToSession);

  // Dodatkowo: wszystkie sesje właściciela (raporty z innym plan_id / fromClient)
  if (opts?.ownerId) {
    try {
      const { data: allRows, error: e2 } = await db
        .from("trainer_client_sessions")
        .select("id, plan_id, owner_id, data")
        .eq("owner_id", opts.ownerId);
      if (!e2 && allRows) {
        const extra = (allRows as CloudRow[])
          .map(rowToSession)
          .filter((s) => {
            if (s.planId === planId) return true;
            if (
              s.fromClient &&
              opts.clientName &&
              namesMatch(s.clientName || "", opts.clientName)
            )
              return true;
            return false;
          });
        cloud = mergeSessions(cloud, extra);
      }
    } catch {
      /* ignore */
    }
  }

  const localRelevant = loadAll().filter((s) => {
    if (s.planId === planId) return true;
    if (
      s.fromClient &&
      opts?.clientName &&
      namesMatch(s.clientName || "", opts.clientName)
    )
      return true;
    return false;
  });
  const merged = mergeSessions(localRelevant, cloud);
  const keepIds = new Set(merged.map((s) => s.id));
  const others = loadAll().filter((s) => !keepIds.has(s.id) && s.planId !== planId);
  const byId = new Map<string, ClientSession>();
  for (const s of [...others, ...merged]) byId.set(s.id, s);
  saveAll([...byId.values()]);

  // PUSH lokalnych (ten plan / raporty) → chmura, żeby telefon i komputer miały to samo
  if (opts?.ownerId) {
    try {
      const cloudStamp = new Map<string, string>();
      for (const s of cloud) cloudStamp.set(s.id, sessionStamp(s));
      await pushClientSessionsToCloud(opts.ownerId, merged, cloudStamp);
    } catch (e) {
      console.error("push client sessions", e);
    }
  }

  return loadClientSessions(planId, opts?.clientName);
}


/** Pobiera wszystkie sesje podopiecznych właściciela i scala z localStorage. */
export async function syncAllClientSessionsFromCloud(
  userId: string,
): Promise<ClientSession[]> {
  const { data, error } = await db
    .from("trainer_client_sessions")
    .select("id, plan_id, owner_id, data")
    .eq("owner_id", userId);
  if (error) throw error;

  const cloud = ((data ?? []) as CloudRow[]).map(rowToSession);
  const local = loadAll();
  const merged = mergeSessions(local, cloud);
  saveAll(merged);

  // Wypchnij sesje tylko lokalne lub nowsze – wtedy telefon zobaczy to z komputera i odwrotnie
  const cloudStamp = new Map<string, string>();
  for (const s of cloud) cloudStamp.set(s.id, sessionStamp(s));
  try {
    await pushClientSessionsToCloud(userId, merged, cloudStamp);
  } catch (e) {
    console.error("push all client sessions", e);
  }

  return loadAllClientSessions();
}

export async function saveClientSessionWithCloud(
  session: ClientSession,
  userId?: string | null,
): Promise<ClientSession[]> {
  const withStamp: ClientSession = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  const local = saveClientSession(withStamp);
  if (!userId) return local;

  const { error } = await db.from("trainer_client_sessions").upsert(
    {
      id: withStamp.id,
      plan_id: withStamp.planId,
      owner_id: userId,
      data: withStamp,
      updated_at: withStamp.updatedAt,
    },
    { onConflict: "id" },
  );

  if (error) throw error;
  return local;
}

export async function removeClientSessionWithCloud(
  id: string,
  userId?: string | null,
): Promise<void> {
  if (!userId) { removeClientSession(id); return; }
  const { error } = await db.from("trainer_client_sessions").delete().eq("id", id);
  if (error) throw error;
  removeClientSession(id);
}

/**
 * Cele z planu → puste pola (wpisujesz wynik).
 * Czas → prevTimeSec; ciężar z planu → prevWeight.
 * Zakres w coachRange (chip w UI), nie w prevReps.
 */
function planSetToEntry(s: PlanSet, rangeHint: string, restSec?: number): SetEntry {
  const explicit = (s.reps || "").trim();
  const hint = explicit || (rangeHint || "").trim();
  const repsRaw = hint.toLowerCase();
  const weightNum = Number(String(s.weight || "0").replace(",", ".")) || 0;
  const setNote = (s.note || "").trim();

  const minMatch = repsRaw.match(/^(\d+(?:[.,]\d+)?)\s*min/);
  if (minMatch?.[1]) {
    const mins = parseFloat(minMatch[1].replace(",", "."));
    return {
      reps: 0,
      weight: 0,
      warmup: !!s.warmup,
      prevTimeSec: Math.round(mins * 60),
      ...(weightNum ? { prevWeight: weightNum } : {}),
      ...(restSec ? { restSec } : {}),
      ...(setNote ? { note: setNote } : {}),
    };
  }

  if (/^\d+:\d+$/.test(repsRaw)) {
    const [m, sec] = repsRaw.split(":").map(Number);
    return {
      reps: 0,
      weight: 0,
      warmup: !!s.warmup,
      prevTimeSec: (m || 0) * 60 + (sec || 0),
      ...(weightNum ? { prevWeight: weightNum } : {}),
      ...(restSec ? { restSec } : {}),
      ...(setNote ? { note: setNote } : {}),
    };
  }

  if (repsRaw.includes("s") || repsRaw.includes("sek")) {
    const n = parseInt(repsRaw, 10) || 0;
    return {
      reps: 0,
      weight: 0,
      warmup: !!s.warmup,
      prevTimeSec: n,
      ...(weightNum ? { prevWeight: weightNum } : {}),
      ...(restSec ? { restSec } : {}),
      ...(setNote ? { note: setNote } : {}),
    };
  }

  // Zakres "8-12" / "8–12" → podpowiedź górnej wartości; pojedyncza liczba → ta liczba
  const rangeMatch = repsRaw.match(/(\d+)\s*[–\-]\s*(\d+)/);
  const single = parseInt(repsRaw, 10);
  const prevReps = rangeMatch
    ? Number(rangeMatch[2])
    : Number.isFinite(single) && single > 0
      ? single
      : undefined;

  return {
    reps: 0,
    weight: 0,
    warmup: !!s.warmup,
    ...(prevReps ? { prevReps } : {}),
    ...(weightNum ? { prevWeight: weightNum } : {}),
    ...(restSec ? { restSec } : {}),
    ...(setNote ? { note: setNote } : {}),
  };
}


function exerciseFromPlan(ex: PlanExercise): Exercise {
  // Kompatybilność: edytor wcześniej zapisywał coachRange/coachRest/coachNote
  const legacy = ex as PlanExercise & {
    coachRange?: string;
    coachRest?: string;
    coachNote?: string;
  };
  const rangeHint = (ex.range || legacy.coachRange || "").trim();
  const restLabel = (ex.rest || legacy.coachRest || "").trim();
  const noteHint = (ex.note || legacy.coachNote || "").trim();
  const restSec = parseRestToSeconds(restLabel);

  // Serie z planu; gdy puste – jedna pusta seria robocza (wynik wpiszesz na treningu)
  const baseSets =
    ex.sets.length > 0
      ? ex.sets
      : [{ reps: "", weight: "", warmup: false }];

  const sets = baseSets.map((s) => planSetToEntry(s, rangeHint, restSec));

  // Rozgrzewka zawsze na górze
  sets.sort((a, b) => Number(!!b.warmup) - Number(!!a.warmup));

  return {
    id: uid(),
    name: (ex.name || "").trim() || "Ćwiczenie",
    sets: sets.length > 0 ? sets : [{ reps: 0, weight: 0 }],
    ...(rangeHint ? { coachRange: rangeHint } : {}),
    ...(restLabel ? { coachRest: restLabel } : {}),
    ...(noteHint ? { coachNote: noteHint } : {}),
  };
}


/**
 * Podświetla w seriach ostatnie powtórzenia i ciężary z historii
 * (tak jak w treningu własnym użytkownika).
 */

/**
 * Podświetla w seriach ostatnie powtórzenia i ciężary z historii
 * (tak jak w treningu własnym użytkownika).
 */
export function applyPreviousPerformance(
  exercises: Exercise[],
  history: Session[],
  beforeDate: string,
): Exercise[] {
  return exercises.map((ex) => {
    const name = (ex.name || "").trim();
    if (!name) return ex;
    const prev = previousExercise(history, beforeDate, name, { includeAll: true });
    if (!prev) return ex;
    const prevSets = prev.exercise.sets ?? [];
    if (!prevSets.length) return ex;

    const workPrev = prevSets.filter((s) => !s.warmup);
    let workIdx = 0;
    let warmIdx = 0;
    const warmPrev = prevSets.filter((s) => s.warmup);

    return {
      ...ex,
      sets: (ex.sets ?? []).map((s) => {
        let p;
        if (s.warmup) {
          p = warmPrev[warmIdx++] ?? warmPrev[warmPrev.length - 1];
        } else {
          p = workPrev[workIdx++] ?? workPrev[workPrev.length - 1];
        }
        if (!p) return s;
        const next = { ...s };
        if (p.timeSec && p.timeSec > 0) next.prevTimeSec = p.timeSec;
        if (p.reps && p.reps > 0) next.prevReps = p.reps;
        if (p.weight && Number(p.weight) > 0) next.prevWeight = Number(p.weight);
        return next;
      }),
    };
  });
}

export function planDayToClientSession(
  planId: string,
  client: Client,
  day: PlanDay,
  date = todayISO(),
): ClientSession {
  return {
    id: uid(),
    planId,
    clientName: client.name || "Podopieczny",
    date,
    dayId: day.id,
    dayName: day.name || day.weekday || "Trening",
    exercises: day.exercises.map(exerciseFromPlan),
    note: "",
    startedAt: new Date().toISOString(),
  };
}

export function emptyClientSession(
  planId: string,
  client: Client,
  date = todayISO(),
): ClientSession {
  return {
    id: uid(),
    planId,
    clientName: client.name || "Podopieczny",
    date,
    dayName: "Wolny trening",
    exercises: [],
    note: "",
    startedAt: new Date().toISOString(),
  };
}

export function clientSessionAsSession(s: ClientSession): Session {
  return {
    date: s.date,
    exercises: s.exercises,
    ...(s.note !== undefined ? { note: s.note } : {}),
  };
}
