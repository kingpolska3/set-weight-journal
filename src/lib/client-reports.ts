/**
 * Raporty treningowe od podopiecznego → trener.
 * Próba zapisu w trainer_client_sessions (owner = trener).
 * Lokalnie: outbox (klient) + inbox (trener, po sync).
 */
import { listPublicTrainers, loadBookingsForClient, type TrainerAvailability } from "@/lib/booking";
import {
  saveClientSessionWithCloud,
  type ClientSession,
} from "@/lib/client-sessions";
import { fetchPublishedPlansForUser } from "@/lib/trainer-plans";
import {
  buildReportFileName,
  buildSessionReportText,
  type ReportMeta,
} from "@/lib/training-report";
import {
  planForDate,
  uid,
  type Session,
  type WeekPlan,
} from "@/lib/workout-store";

export type TrainerTarget = {
  trainerId: string;
  trainerName: string;
  /** plan trenera powiązany z podopiecznym (jeśli jest) */
  planId?: string;
  source: "assigned" | "booking" | "public";
};

export type ClientTrainingReport = {
  id: string;
  trainerId: string;
  trainerName: string;
  planId?: string;
  clientUserId: string;
  clientName: string;
  date: string;
  dayName: string;
  reportText: string;
  fileName: string;
  session: Session;
  sentAt: string;
  fromClient: true;
};

const OUTBOX_KEY = "client-reports-outbox-v1";
const INBOX_KEY = "client-reports-inbox-v1";

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota */
  }
}

export function loadOutboxReports(): ClientTrainingReport[] {
  return loadJson<ClientTrainingReport[]>(OUTBOX_KEY, []);
}

export function loadInboxReports(): ClientTrainingReport[] {
  return loadJson<ClientTrainingReport[]>(INBOX_KEY, []).sort((a, b) =>
    a.sentAt < b.sentAt ? 1 : -1,
  );
}

function pushOutbox(r: ClientTrainingReport) {
  const list = loadOutboxReports().filter((x) => x.id !== r.id);
  saveJson(OUTBOX_KEY, [r, ...list].slice(0, 50));
}

export function pushInboxReport(r: ClientTrainingReport) {
  const list = loadInboxReports().filter((x) => x.id !== r.id);
  saveJson(INBOX_KEY, [r, ...list].slice(0, 100));
}

export function removeInboxReport(id: string) {
  saveJson(
    INBOX_KEY,
    loadInboxReports().filter((x) => x.id !== id),
  );
}

/** Lista trenerów do wyboru: przypisani (plany) → rezerwacje → publiczni. */
export async function listTrainerTargets(userId: string | undefined | null): Promise<TrainerTarget[]> {
  const map = new Map<string, TrainerTarget>();

  if (userId) {
    try {
      const published = await fetchPublishedPlansForUser(userId);
      for (const p of published) {
        const name =
          (p.data?.name || "").trim() && p.owner_id
            ? `Trener · plan „${p.data.name}"`
            : "Przypisany trener";
        map.set(p.owner_id, {
          trainerId: p.owner_id,
          trainerName: name,
          planId: p.id,
          source: "assigned",
        });
      }
    } catch {
      /* offline / brak share */
    }

    try {
      const bookings = loadBookingsForClient(userId);
      for (const b of bookings) {
        if (!b.trainerId) continue;
        if (map.has(b.trainerId)) continue;
        map.set(b.trainerId, {
          trainerId: b.trainerId,
          trainerName: (b as { trainerName?: string }).trainerName || "Trener z rezerwacji",
          source: "booking",
        });
      }
    } catch {
      /* ignore */
    }
  }

  for (const t of listPublicTrainers()) {
    if (map.has(t.trainerId)) {
      const prev = map.get(t.trainerId)!;
      if (t.trainerName?.trim() && prev.source !== "assigned") {
        map.set(t.trainerId, {
          ...prev,
          trainerName: t.trainerName.trim(),
        });
      }
      continue;
    }
    map.set(t.trainerId, {
      trainerId: t.trainerId,
      trainerName: (t.trainerName || "Trener").trim(),
      source: "public",
    });
  }

  const order = { assigned: 0, booking: 1, public: 2 };
  return [...map.values()].sort(
    (a, b) =>
      order[a.source] - order[b.source] ||
      a.trainerName.localeCompare(b.trainerName, "pl"),
  );
}

/** Jedyny przypisany trener (auto-wybór w przyszłości). */
export function getAssignedTrainer(targets: TrainerTarget[]): TrainerTarget | null {
  const assigned = targets.filter((t) => t.source === "assigned");
  if (assigned.length === 1) return assigned[0];
  return null;
}

function sessionToClientSessionPayload(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta,
  target: TrainerTarget,
  reportId: string,
  reportText: string,
  fileName: string,
  clientUserId: string,
): ClientSession & {
  fromClient: true;
  reportText: string;
  fileName: string;
  clientUserId: string;
  trainerId: string;
} {
  return {
    id: reportId,
    planId: target.planId || `client-report:${target.trainerId}`,
    clientName: meta.athleteName?.trim() || "Podopieczny",
    date: session.date,
    dayName: planForDate(session.date, plan),
    exercises: session.exercises,
    note: [session.note?.trim(), "[Raport wysłany przez podopiecznego]"].filter(Boolean).join("\n"),
    startedAt: session.startTime,
    endedAt: session.endTime,
    updatedAt: new Date().toISOString(),
    fromClient: true,
    reportText,
    fileName,
    clientUserId,
    trainerId: target.trainerId,
  };
}

/**
 * Wysyła raport do wybranego trenera.
 * Zapis w chmurze (sesja u trenera) + outbox lokalny + inbox lokalny (gdy ten sam device test).
 */
export async function sendReportToTrainer(opts: {
  session: Session;
  plan: WeekPlan;
  meta: ReportMeta;
  target: TrainerTarget;
  clientUserId: string;
}): Promise<{ ok: true; report: ClientTrainingReport } | { ok: false; error: string }> {
  const { session, plan, meta, target, clientUserId } = opts;
  if (!target.trainerId) return { ok: false, error: "Nie wybrano trenera" };

  const reportText = buildSessionReportText(session, plan, meta);
  const fileName = buildReportFileName(session.date, meta.athleteName);
  const reportId = uid();
  const sentAt = new Date().toISOString();

  const report: ClientTrainingReport = {
    id: reportId,
    trainerId: target.trainerId,
    trainerName: target.trainerName,
    planId: target.planId,
    clientUserId,
    clientName: meta.athleteName?.trim() || "Podopieczny",
    date: session.date,
    dayName: planForDate(session.date, plan),
    reportText,
    fileName,
    session: { ...session },
    sentAt,
    fromClient: true,
  };

  pushOutbox(report);

  // Inbox lokalny (gdy test na jednym urządzeniu / po sync w przyszłości)
  try {
    const inbox = loadInboxReports();
    // tylko jeśli ten user to trener-odbiorca na tym urządzeniu – i tak trzymamy po trainerId przy sync
    saveJson(INBOX_KEY, [report, ...inbox.filter((x) => x.id !== report.id)].slice(0, 100));
  } catch {
    /* ignore */
  }

  try {
    const payload = sessionToClientSessionPayload(
      session,
      plan,
      meta,
      target,
      reportId,
      reportText,
      fileName,
      clientUserId,
    );
    // owner_id w chmurze = trener (żeby widział u siebie)
    await saveClientSessionWithCloud(
      payload,
      target.trainerId,
    );
  } catch (e) {
    console.warn("Cloud send report failed", e);
    // lokalny outbox i tak jest; trener zobaczy po udanym sync gdy RLS pozwoli
    return {
      ok: true,
      report,
    };
  }

  return { ok: true, report };
}

/** Pobierz raporty „od klienta” z listy sesji trenera. */
export function isClientOriginSession(s: ClientSession): boolean {
  return Boolean((s as ClientSession & { fromClient?: boolean }).fromClient);
}

export function clientSessionToReportText(s: ClientSession): string {
  const ext = s as ClientSession & { reportText?: string };
  if (ext.reportText?.trim()) return ext.reportText;
  const lines = [
    `Raport: ${s.clientName}`,
    `Data: ${s.date} · ${s.dayName}`,
    "",
  ];
  s.exercises.forEach((ex, i) => {
    lines.push(`${i + 1}. ${ex.name}`);
    (ex.sets || []).forEach((set, si) => {
      lines.push(`   ${set.warmup ? "R" : si + 1}) ${set.reps}×${set.weight} kg`);
    });
  });
  if (s.note) lines.push("", s.note);
  return lines.join("\n");
}
