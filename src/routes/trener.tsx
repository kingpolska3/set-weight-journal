import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye,
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  History,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppNav } from "@/components/AppNav";
import { useAuth } from "@/hooks/useAuth";
import { useTrainerAccess } from "@/hooks/useTrainerAccess";
import {
  BOOKING_STATUS_LABEL,
  formatDatePL,
  loadBookingsForTrainer,
  loadAvailability,
  minutesToLabel,
  syncTrainerCloud,
  type Booking,
} from "@/lib/booking";
import {
  clientSessionAsSession,
  type ClientSession,
  loadAllClientSessions,
  loadClientSessions,
  removeClientSessionWithCloud,
  syncAllClientSessionsFromCloud,
} from "@/lib/client-sessions";
import {
  clientSessionToReportText,
  isClientOriginSession,
} from "@/lib/client-reports";
import {
  createPlan,
  fetchPlans,
  publishPlanUpdate,
  type PlanRow,
} from "@/lib/trainer-plans";
import { exportSessionReportPdf } from "@/lib/training-report";
import { formatRepsOrTime, loadPlan, sessionVolume, shortDatePL, workingSets } from "@/lib/workout-store";

export const Route = createFileRoute("/trener")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; client?: string } => ({
    tab: typeof s.tab === "string" ? s.tab : undefined,
    client: typeof s.client === "string" ? s.client : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Panel trenera — podopieczni i plany" },
      {
        name: "description",
        content: "Zarządzaj podopiecznymi, planami, sesjami i rezerwacjami w jednym miejscu.",
      },
    ],
  }),
  component: TrainerPanelPage,
});

type TabId = "podopieczni" | "kalendarz" | "sesje" | "ustawienia";

const TABS: { id: TabId; label: string; icon: typeof Users }[] = [
  { id: "podopieczni", label: "Podopieczni", icon: Users },
  { id: "kalendarz", label: "Kalendarz", icon: CalendarDays },
  { id: "sesje", label: "Sesje", icon: History },
  { id: "ustawienia", label: "Ustawienia", icon: Settings2 },
];

const NOTES_KEY = "trainer-private-notes-v1";

function loadPrivateNotes(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Record<string, string>;
    return p && typeof p === "object" ? p : {};
  } catch {
    return {};
  }
}

function savePrivateNote(planId: string, text: string) {
  const all = loadPrivateNotes();
  all[planId] = text;
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(all));
  } catch {
    /* quota */
  }
}

function startOfWeekISO(d = new Date()): string {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Pon=0
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const dd = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function todayISOLocal(): string {
  const x = new Date();
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const dd = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function daysSince(dateISO: string | undefined): number | null {
  if (!dateISO) return null;
  const a = new Date(dateISO + "T12:00:00");
  const b = new Date();
  b.setHours(12, 0, 0, 0);
  return Math.floor((b.getTime() - a.getTime()) / 86400000);
}

function clientMatchesBooking(plan: PlanRow, b: Booking): boolean {
  const name = (plan.data.name || "").toLowerCase().trim();
  return (
    b.clientId === plan.id ||
    (!!name && (b.clientName || "").toLowerCase().trim() === name)
  );
}

function statusForClient(
  plan: PlanRow,
  sessions: ClientSession[],
  bookings: Booking[],
): { label: string; tone: string; line: string } {
  const hasDays = (plan.data.days ?? []).some((d) => (d.exercises ?? []).length > 0);
  const weekStart = startOfWeekISO();
  const sessionsThisWeek = sessions.filter((s) => s.date >= weekStart).length;
  const last = sessions[0];
  const lastLabel = last ? shortDatePL(last.date) : "—";
  const idle = daysSince(last?.date);
  const nextBooking = bookings
    .filter(
      (b) =>
        clientMatchesBooking(plan, b) &&
        (b.status === "pending" || b.status === "confirmed") &&
        b.date >= todayISOLocal(),
    )
    .sort((a, b) => (a.date + String(a.startMin)).localeCompare(b.date + String(b.startMin)))[0];
  const bookingBit = nextBooking
    ? `najbliższa rez.: ${formatDatePL(nextBooking.date)} ${minutesToLabel(nextBooking.startMin)}`
    : "brak rezerwacji";
  const weekBit =
    sessionsThisWeek > 0
      ? `ten tydzień: ${sessionsThisWeek}×`
      : hasDays
        ? "ten tydzień: brak treningu"
        : "brak planu";
  const line = `Ostatni: ${lastLabel} · ${weekBit} · ${bookingBit}`;

  if (nextBooking?.status === "pending")
    return { label: "Oczekuje na rezerwację", tone: "text-amber-500", line };
  if (!hasDays) return { label: "Brak planu", tone: "text-muted-foreground", line };
  if (sessions.length === 0) return { label: "Plan aktywny · brak sesji", tone: "text-primary", line };
  if (idle !== null && idle >= 7)
    return { label: `Brak aktywności ${idle} dni`, tone: "text-amber-500", line };
  if (sessionsThisWeek > 0) return { label: "Aktywny w tym tygodniu", tone: "text-primary", line };
  return { label: "Plan aktywny", tone: "text-primary", line };
}

function TrainerPanelPage() {
  const { user, loading } = useAuth();
  const { isTrainer, checking } = useTrainerAccess(user?.id);
  const navigate = useNavigate();
  const search = Route.useSearch();

  const tab: TabId =
    search.tab === "kalendarz" || search.tab === "sesje" || search.tab === "ustawienia"
      ? search.tab
      : "podopieczni";
  const clientId = search.client || null;

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [allSessions, setAllSessions] = useState<ClientSession[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ready, setReady] = useState(false);
  const [newName, setNewName] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>(() => loadPrivateNotes());
  const [publishing, setPublishing] = useState<string | null>(null);
  /** Wybór dnia treningu przed startem sesji z podopiecznym */
  const [startPickPlanId, setStartPickPlanId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setPlans([]);
      setAllSessions([]);
      setBookings([]);
      setReady(true);
      return;
    }
    try {
      const [rows] = await Promise.all([
        fetchPlans(user.id),
        syncAllClientSessionsFromCloud(user.id).catch(() => loadAllClientSessions()),
        syncTrainerCloud(user.id).catch(() => null),
      ]);
      setPlans(rows.filter((p) => p.access === "owner"));
      setAllSessions(loadAllClientSessions());
      setBookings(loadBookingsForTrainer(user.id));
    } catch {
      try {
        setPlans((await fetchPlans(user.id)).filter((p) => p.access === "owner"));
      } catch {
        setPlans([]);
      }
      setAllSessions(loadAllClientSessions());
      setBookings(user ? loadBookingsForTrainer(user.id) : []);
    } finally {
      setReady(true);
    }
  }, [user]);

  useEffect(() => {
    if (loading || checking) return;
    if (!user) {
      setReady(true);
      return;
    }
    if (!isTrainer) {
      void navigate({ to: "/narzedzia", replace: true });
      return;
    }
    void refresh();
  }, [user, loading, checking, isTrainer, navigate, refresh]);

  const setTab = (id: TabId) => {
    void navigate({
      to: "/trener",
      search: clientId ? { tab: id, client: clientId } : { tab: id },
    });
  };

  const openClient = (id: string) => {
    void navigate({ to: "/trener", search: { tab: "podopieczni", client: id } });
  };

  const openStartPicker = (planId: string) => {
    setStartPickPlanId(planId);
  };

  const startWithDay = (planId: string, dayId?: string) => {
    setStartPickPlanId(null);
    void navigate({
      to: "/trening-podopieczny",
      search: dayId ? { plan: planId, day: dayId } : { plan: planId },
    });
  };

  const startPickPlan = plans.find((p) => p.id === startPickPlanId) ?? null;

  const closeClient = () => {
    void navigate({ to: "/trener", search: { tab: "podopieczni" } });
  };

  const addClient = async () => {
    const name = newName.trim();
    if (!name || !user) return;
    try {
      const row = await createPlan(user.id, {
        id: crypto.randomUUID(),
        name,
        goal: "",
        days: [],
        trainingDays: [],
        intake: {},
      });
      setNewName("");
      toast.success(`Dodano: ${name}`);
      await refresh();
      openClient(row.id);
    } catch {
      toast.error("Nie udało się dodać podopiecznego");
    }
  };

  const publish = async (plan: PlanRow) => {
    if (!user) return;
    setPublishing(plan.id);
    try {
      await publishPlanUpdate(plan.id, plan.data);
      toast.success("Wysłano uaktualnienie planu");
    } catch {
      toast.error("Nie udało się opublikować aktualizacji");
    } finally {
      setPublishing(null);
    }
  };

  const active = useMemo(
    () => (clientId ? plans.find((p) => p.id === clientId) ?? null : null),
    [clientId, plans],
  );

  if (loading || checking) {
    return (
      <main className="min-h-screen bg-background pb-24">
        <p className="p-8 text-center text-sm text-muted-foreground">Ładowanie…</p>
        <AppNav />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-background pb-24">
        <div className="mx-auto max-w-2xl px-4 py-10">
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Zaloguj się w{" "}
            <Link to="/profil" className="font-medium text-primary">
              Profilu
            </Link>
            , aby otworzyć panel trenera.
          </p>
        </div>
        <AppNav />
      </main>
    );
  }

  if (!isTrainer) {
    return (
      <main className="min-h-screen bg-background pb-24">
        <div className="mx-auto max-w-2xl px-4 py-10">
          <p className="text-sm text-muted-foreground">Brak dostępu do panelu trenera.</p>
        </div>
        <AppNav />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="border-b border-border px-4 pb-4 pt-8">
        <div className="mx-auto max-w-2xl">
          {active ? (
            <button
              type="button"
              onClick={closeClient}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Podopieczni
            </button>
          ) : (
            <div className="flex items-center gap-2 text-primary">
              <ClipboardList className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em]">Panel trenera</span>
            </div>
          )}
          <h1 className="mt-2 text-2xl font-bold text-foreground">
            {active ? active.data.name || "Podopieczny" : "Trener"}
          </h1>
          {active?.data.goal ? (
            <p className="mt-1 text-sm text-muted-foreground">Cel: {active.data.goal}</p>
          ) : !active ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Podopieczni, kalendarz, sesje i ustawienia w jednym miejscu.
            </p>
          ) : null}
        </div>
      </header>

      {!active && (
        <div className="mx-auto max-w-2xl space-y-3 px-4 pt-4">
          <div className="flex gap-1 rounded-xl border border-border bg-card p-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors ${
                  tab === id
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void navigate({ to: "/plany", search: { from: "trener" } })}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-semibold text-primary-foreground"
          >
            <ClipboardList className="h-4 w-4" /> Tworzenie planów treningowych
          </button>
        </div>
      )}

      <section className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {!ready ? (
          <p className="text-sm text-muted-foreground">Ładowanie danych…</p>
        ) : active ? (
          <ClientDetail
            plan={active}
            sessions={loadClientSessions(active.id)}
            bookings={bookings.filter(
              (b) =>
                (b.clientName || "").toLowerCase() === (active.data.name || "").toLowerCase() ||
                b.clientId === active.id,
            )}
            note={notes[active.id] ?? ""}
            onNoteChange={(text) => {
              setNotes((prev) => ({ ...prev, [active.id]: text }));
              savePrivateNote(active.id, text);
            }}
            onPublish={() => void publish(active)}
            publishing={publishing === active.id}
            onStartTraining={() => openStartPicker(active.id)}
            onOpenFullPlan={() =>
              void navigate({
                to: "/plany",
                search: { planId: active.id, from: "trener" },
              })
            }
            userId={user.id}
            onSessionsChanged={() => void refresh()}
          />
        ) : tab === "podopieczni" ? (
          <PodopieczniTab
            plans={plans}
            allSessions={allSessions}
            bookings={bookings}
            newName={newName}
            setNewName={setNewName}
            onAdd={() => void addClient()}
            onOpen={openClient}
            onStart={(id) => openStartPicker(id)}
            onPublish={(p) => void publish(p)}
            publishing={publishing}
          />
        ) : tab === "kalendarz" ? (
          <KalendarzTab bookings={bookings} plans={plans} sessions={allSessions} />
        ) : tab === "sesje" ? (
          <SesjeTab sessions={allSessions} plans={plans} />
        ) : (
          <UstawieniaTab userId={user.id} onRefresh={() => void refresh()} />
        )}
      </section>
      {startPickPlan ? (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Wybierz trening"
          onClick={() => setStartPickPlanId(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Start treningu
                </p>
                <h2 className="text-lg font-bold text-foreground">
                  {startPickPlan.data.name || "Podopieczny"}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Wybierz dzień z planu albo wolny trening
                </p>
                {(notes[startPickPlan.id] || "").trim() ? (
                  <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                    <span className="font-semibold">Notatka: </span>
                    {(notes[startPickPlan.id] || "").trim().slice(0, 220)}
                    {(notes[startPickPlan.id] || "").trim().length > 220 ? "…" : ""}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setStartPickPlanId(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Zamknij"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="space-y-2">
              {(startPickPlan.data.days ?? [])
                .filter((d) => (d.exercises ?? []).length > 0)
                .map((d) => {
                  const label =
                    d.weekday?.trim() ||
                    d.name?.trim() ||
                    "Trening";
                  const sub =
                    d.weekday && d.name && d.weekday.trim() !== d.name.trim()
                      ? d.name
                      : `${(d.exercises ?? []).length} ćw.`;
                  return (
                    <li key={d.id}>
                      <button
                        type="button"
                        onClick={() => startWithDay(startPickPlan.id, d.id)}
                        className="flex w-full items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3 py-3 text-left transition-colors hover:border-primary"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                          <Play className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-foreground">
                            Start: {label}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {sub}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}

              <li>
                <button
                  type="button"
                  onClick={() => startWithDay(startPickPlan.id)}
                  className="flex w-full items-center gap-3 rounded-xl border border-dashed border-border px-3 py-3 text-left transition-colors hover:border-primary"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                    <Plus className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      Wolny trening
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      Pusty dziennik — dodajesz ćwiczenia od zera
                    </span>
                  </span>
                </button>
              </li>
            </ul>

            {(startPickPlan.data.days ?? []).filter((d) => (d.exercises ?? []).length > 0)
              .length === 0 ? (
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                Brak dni z ćwiczeniami w planie. Użyj „Edytuj plan” albo wybierz wolny trening.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <AppNav />
    </main>
  );
}

function PodopieczniTab({
  plans,
  allSessions,
  bookings,
  newName,
  setNewName,
  onAdd,
  onOpen,
  onStart,
  onPublish,
  publishing,
}: {
  plans: PlanRow[];
  allSessions: ClientSession[];
  bookings: Booking[];
  newName: string;
  setNewName: (v: string) => void;
  onAdd: () => void;
  onOpen: (id: string) => void;
  onStart: (id: string) => void;
  onPublish: (p: PlanRow) => void;
  publishing: string | null;
}) {
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onAdd()}
          placeholder="Imię podopiecznego…"
          maxLength={60}
          className="min-w-0 flex-1 rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Dodaj
        </button>
      </div>

      {plans.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center">
          <p className="text-sm font-medium text-foreground">Brak podopiecznych</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Dodaj pierwszą osobę, aby tworzyć plany i logować wspólne treningi.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {plans.map((plan) => {
            const sessions = allSessions.filter((s) => s.planId === plan.id);
            const st = statusForClient(plan, sessions, bookings);
            return (
              <li
                key={plan.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <button type="button" onClick={() => onOpen(plan.id)} className="w-full text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-foreground">
                        {plan.data.name || "Bez nazwy"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {plan.data.goal?.trim()
                          ? plan.data.goal
                          : "Brak ustawionego celu"}
                      </p>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px]">
                    <p className={`font-medium ${st.tone}`}>{st.label}</p>
                    <p className="text-muted-foreground">{st.line}</p>
                  </div>
                </button>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <ActionBtn
                    icon={ClipboardList}
                    label="Plan"
                    onClick={() => onOpen(plan.id)}
                  />
                  <ActionBtn
                    icon={Play}
                    label="Start"
                    onClick={() => onStart(plan.id)}
                  />
                  <ActionBtn
                    icon={History}
                    label="Historia"
                    onClick={() => onOpen(plan.id)}
                  />
                  <ActionBtn
                    icon={Share2}
                    label={publishing === plan.id ? "…" : "Aktualizacja"}
                    onClick={() => onPublish(plan)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ActionBtn({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Play;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/50 px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:border-primary"
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function ClientDetail({
  plan,
  sessions,
  bookings,
  note,
  onNoteChange,
  onPublish,
  publishing,
  onStartTraining,
  onOpenFullPlan,
  userId,
  onSessionsChanged,
}: {
  plan: PlanRow;
  sessions: ClientSession[];
  bookings: Booking[];
  note: string;
  onNoteChange: (t: string) => void;
  onPublish: () => void;
  publishing: boolean;
  onStartTraining: () => void;
  onOpenFullPlan: () => void;
  userId: string;
  onSessionsChanged: () => void;
}) {
  const navigate = useNavigate();

  const progress = useMemo(() => {
    let volume = 0;
    let sets = 0;
    const byEx = new Map<string, { name: string; volume: number; top: number }>();
    for (const s of sessions) {
      const as = clientSessionAsSession(s);
      volume += sessionVolume(as);
      for (const ex of as.exercises ?? []) {
        const ws = workingSets(ex.sets ?? []);
        sets += ws.length;
        const key = (ex.name || "").toLowerCase().trim();
        if (!key) continue;
        const vol = ws.reduce((a, x) => a + (Number(x.weight) || 0) * (Number(x.reps) || 0), 0);
        const top = ws.reduce((a, x) => Math.max(a, Number(x.weight) || 0), 0);
        const prev = byEx.get(key);
        if (!prev) byEx.set(key, { name: ex.name, volume: vol, top });
        else byEx.set(key, { name: ex.name, volume: prev.volume + vol, top: Math.max(prev.top, top) });
      }
    }
    const topEx = [...byEx.values()].sort((a, b) => b.volume - a.volume).slice(0, 6);
    return { volume, sets, sessions: sessions.length, topEx };
  }, [sessions]);

  const upcoming = bookings
    .filter((b) => b.status === "pending" || b.status === "confirmed")
    .sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin))
    .slice(0, 5);

  const deleteSession = async (id: string) => {
    if (!confirm("Usunąć ten trening z historii? Zmiana zsynchronizuje się w chmurze.")) return;
    try {
      await removeClientSessionWithCloud(id, userId);
      toast.success("Usunięto trening");
      onSessionsChanged();
    } catch {
      toast.error("Nie udało się usunąć treningu");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onStartTraining}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Play className="h-4 w-4" /> Start treningu
        </button>
        <button
          type="button"
          onClick={onOpenFullPlan}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-foreground"
        >
          <ClipboardList className="h-4 w-4" /> Edytuj plan
        </button>
        <button
          type="button"
          onClick={onPublish}
          disabled={publishing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-medium text-primary disabled:opacity-50"
        >
          <Share2 className="h-4 w-4" />
          {publishing ? "Wysyłanie…" : "Udostępnij aktualizację"}
        </button>
      </div>

      {/* Plan */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Plan treningowy</h2>
        {(plan.data.days ?? []).length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Brak dni w planie. Użyj „Edytuj plan”, aby dodać ćwiczenia.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {(plan.data.days ?? []).map((d) => (
              <li key={d.id} className="rounded-xl border border-border/80 bg-secondary/30 p-3">
                <p className="text-sm font-medium text-foreground">
                  {d.name}
                  {d.weekday ? (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {d.weekday}
                    </span>
                  ) : null}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {(d.exercises ?? []).map((ex) => (
                    <li key={ex.id} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{ex.name}</span>
                      {" · "}
                      {(ex.sets ?? []).length} serii
                      {ex.coachNote || ex.note ? (
                        <span className="block text-[11px] text-muted-foreground/90">
                          {ex.coachNote || ex.note}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Historia */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Historia treningów</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Synchronizowana w chmurze między urządzeniami tego konta. Możesz edytować i usuwać.
        </p>
        {sessions.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Brak zapisanych sesji.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessions.slice(0, 30).map((s) => {
              const vol = sessionVolume(clientSessionAsSession(s));
              return (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {shortDatePL(s.date)}
                      {s.dayName ? ` · ${s.dayName}` : ""}
                    </p>
                    <p className="text-muted-foreground">
                      {(s.exercises ?? []).length} ćw. · {Math.round(vol)} kg
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      title="Edytuj trening"
                      onClick={() =>
                        void navigate({
                          to: "/trening-podopieczny",
                          search: { plan: plan.id, session: s.id },
                        })
                      }
                      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:border-primary hover:text-primary"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Usuń trening"
                      onClick={() => void deleteSession(s.id)}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:border-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Postępy */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Postępy</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Sesje" value={String(progress.sessions)} />
          <Stat label="Objętość" value={`${Math.round(progress.volume)} kg`} />
          <Stat label="Serie" value={String(progress.sets)} />
        </div>
        {progress.topEx.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {progress.topEx.map((ex) => (
              <li
                key={ex.name}
                className="flex justify-between text-xs text-muted-foreground"
              >
                <span className="truncate font-medium text-foreground">{ex.name}</span>
                <span className="tabular-nums">
                  max {ex.top} kg · {Math.round(ex.volume)} kg obj.
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Notatki prywatne */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">Notatki trenera</h2>
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Widoczne tylko dla Ciebie — nie trafiają do planu klienta.
        </p>
        <textarea
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          rows={4}
          placeholder="Obserwacje, kontuzje, ustalenia…"
          className="mt-2 w-full resize-y rounded-xl border border-input bg-secondary px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
        />
      </section>

      {/* Rezerwacje */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Rezerwacje</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Brak nadchodzących terminów z tą osobą.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {upcoming.map((b) => (
              <li
                key={b.id}
                className="rounded-lg border border-border/70 px-3 py-2 text-xs text-muted-foreground"
              >
                <span className="font-medium text-foreground">
                  {formatDatePL(b.date)} · {minutesToLabel(b.startMin)}–
                  {minutesToLabel(b.endMin)}
                </span>
                {" · "}
                {BOOKING_STATUS_LABEL[b.status] ?? b.status}
                {b.location ? ` · ${b.location}` : ""}
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/rezerwacje"
          className="mt-2 inline-block text-[11px] font-medium text-primary"
        >
          Otwórz rezerwacje →
        </Link>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-secondary/40 px-2 py-2 text-center">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function KalendarzTab({
  bookings,
  plans,
  sessions,
}: {
  bookings: Booking[];
  plans: PlanRow[];
  sessions: ClientSession[];
}) {
  const today = todayISOLocal();
  const weekStart = startOfWeekISO();
  const list = [...bookings].sort((a, b) =>
    (a.date + String(a.startMin)).localeCompare(b.date + String(b.startMin)),
  );
  const upcoming = list.filter(
    (b) => (b.status === "pending" || b.status === "confirmed") && b.date >= today,
  );

  const weekdayNames = ["Nd", "Pon", "Wt", "Śr", "Czw", "Pt", "Sob"];
  const todayWd = weekdayNames[new Date().getDay()];

  const todayFromPlan = plans.filter((p) =>
    (p.data.days ?? []).some((d) => {
      const wd = (d.weekday || "").trim();
      return wd && wd.startsWith(todayWd) && (d.exercises ?? []).length > 0;
    }),
  );
  const todayBookings = upcoming.filter((b) => b.date === today);
  const inactive = plans
    .map((p) => {
      const last = sessions.filter((s) => s.planId === p.id)[0];
      const idle = daysSince(last?.date);
      return { plan: p, idle, last };
    })
    .filter((x) => x.idle === null || x.idle >= 7)
    .sort((a, b) => (b.idle ?? 999) - (a.idle ?? 999));

  const weekSessions = sessions.filter((s) => s.date >= weekStart);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Dziś ({todayWd})</h2>
        <div className="mt-2 space-y-2">
          {todayBookings.length === 0 && todayFromPlan.length === 0 ? (
            <p className="text-xs text-muted-foreground">Brak rezerwacji i dni planu na dziś.</p>
          ) : null}
          {todayBookings.map((b) => (
            <div key={b.id} className="rounded-lg border border-border/70 px-3 py-2 text-xs">
              <p className="font-medium text-foreground">
                {minutesToLabel(b.startMin)} · {b.clientName}
              </p>
              <p className="text-muted-foreground">
                Rezerwacja · {BOOKING_STATUS_LABEL[b.status] ?? b.status}
              </p>
            </div>
          ))}
          {todayFromPlan.map((p) => (
            <div key={p.id} className="rounded-lg border border-border/70 px-3 py-2 text-xs">
              <p className="font-medium text-foreground">{p.data.name || "Podopieczny"}</p>
              <p className="text-muted-foreground">Dzień z planu na {todayWd}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Ten tydzień</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Zalogowane sesje: {weekSessions.length} · Nadchodzące rezerwacje: {upcoming.length}
        </p>
        {weekSessions.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Jeszcze brak sesji w tym tygodniu.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {weekSessions.slice(0, 12).map((s) => (
              <li key={s.id} className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{shortDatePL(s.date)}</span>
                {" · "}
                {s.clientName}
                {s.dayName ? ` · ${s.dayName}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Bez aktywności (≥ 7 dni)</h2>
        {inactive.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Wszyscy mieli niedawno trening lub są nowi z sesją.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {inactive.map(({ plan, idle, last }) => (
              <li key={plan.id} className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{plan.data.name || "Bez nazwy"}</span>
                {" · "}
                {idle === null ? "brak sesji" : `${idle} dni temu`}
                {last ? ` (${shortDatePL(last.date)})` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link
        to="/rezerwacje"
        className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground"
      >
        <span>Pełny widok rezerwacji i potwierdzeń</span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Nadchodzące rezerwacje
        </h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Brak nadchodzących terminów.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {upcoming.map((b) => (
              <BookingRow key={b.id} b={b} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BookingRow({ b }: { b: Booking }) {
  return (
    <li className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs">
      <p className="font-medium text-foreground">
        {formatDatePL(b.date)} · {minutesToLabel(b.startMin)}–{minutesToLabel(b.endMin)}
      </p>
      <p className="text-muted-foreground">
        {b.clientName}
        {b.location ? ` · ${b.location}` : ""} · {BOOKING_STATUS_LABEL[b.status] ?? b.status}
      </p>
    </li>
  );
}

function SesjeTab({
  sessions,
  plans,
}: {
  sessions: ClientSession[];
  plans: PlanRow[];
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const nameByPlan = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of plans) m.set(p.id, p.data.name || "Bez nazwy");
    return m;
  }, [plans]);

  const sorted = [...sessions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const fromClient = sorted.filter((s) => isClientOriginSession(s));
  const own = sorted.filter((s) => !isClientOriginSession(s));

  const downloadClientReport = (s: ClientSession) => {
    const weekPlan = loadPlan();
    const asSession = clientSessionAsSession(s);
    const fileName = exportSessionReportPdf(asSession, weekPlan, {
      athleteName: s.clientName,
    });
    try {
      void navigator.clipboard.writeText(clientSessionToReportText(s));
    } catch {
      /* ignore */
    }
    return fileName;
  };

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Raporty od podopiecznych
        </h2>
        <p className="text-[11px] text-muted-foreground">
          Gdy podopieczny wyśle raport z zakładki Trening, pojawi się tutaj — podgląd ćwiczeń i PDF.
        </p>
        {fromClient.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
            Brak raportów od podopiecznych.
          </p>
        ) : (
          <ul className="space-y-2">
            {fromClient.slice(0, 30).map((s) => {
              const open = previewId === s.id;
              return (
              <li
                key={s.id}
                className="rounded-xl border border-primary/30 bg-card px-3 py-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {s.clientName || nameByPlan.get(s.planId) || "Podopieczny"}
                    </p>
                    <p className="text-muted-foreground">
                      {shortDatePL(s.date)}
                      {s.dayName ? ` · ${s.dayName}` : ""} · {(s.exercises ?? []).length} ćw. ·{" "}
                      {Math.round(sessionVolume(clientSessionAsSession(s)))} kg
                    </p>
                    <span className="mt-1 inline-block rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      Od podopiecznego
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewId(open ? null : s.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[11px] font-medium text-foreground hover:border-primary"
                    >
                      <Eye className="h-3.5 w-3.5 text-primary" />
                      {open ? "Zwiń" : "Podgląd"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const fn = downloadClientReport(s);
                          toast.success(
                            fn
                              ? `PDF: zapisz jako „${fn}”`
                              : "Otwarto podgląd PDF",
                          );
                        } catch (e) {
                          console.error(e);
                          toast.error("Nie udało się otworzyć PDF");
                        }
                      }}
                      className="rounded-lg border border-border px-2 py-1.5 text-[11px] font-medium text-primary hover:border-primary"
                    >
                      Pobierz PDF
                    </button>
                  </div>
                </div>

                {open ? (
                  <div className="mt-3 space-y-2 border-t border-border/80 pt-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Co zrobił na treningu
                    </p>
                    {(s.exercises ?? []).length === 0 ? (
                      <p className="text-muted-foreground">Brak ćwiczeń w raporcie.</p>
                    ) : (
                      <ul className="space-y-2">
                        {(s.exercises ?? []).map((ex, i) => (
                          <li
                            key={ex.id || i}
                            className="rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-2"
                          >
                            <p className="font-semibold text-foreground">
                              {i + 1}. {ex.name?.trim() || "Ćwiczenie"}
                            </p>
                            {ex.coachRange?.trim() ? (
                              <p className="mt-0.5 text-[10px] text-primary">
                                Zakres: {ex.coachRange}
                              </p>
                            ) : null}
                            <ul className="mt-1 space-y-0.5 text-muted-foreground">
                              {(ex.sets ?? []).map((set, si) => (
                                <li key={si} className="tabular-nums">
                                  {set.warmup ? "R" : si + 1}.{" "}
                                  {formatRepsOrTime(set)}×{set.weight} kg
                                  {set.note?.trim() ? (
                                    <span className="text-muted-foreground/80">
                                      {" "}
                                      — {set.note.trim()}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                            {ex.coachNote?.trim() ? (
                              <p className="mt-1 text-[10px] text-muted-foreground">
                                Uwagi: {ex.coachNote}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                    {s.note?.trim() ? (
                      <div className="rounded-lg border border-border/60 bg-secondary/30 px-2.5 py-2">
                        <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                          Notatka
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                          {s.note.replace("[Raport wysłany przez podopiecznego]", "").trim() ||
                            s.note}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Sesje z trenerem
        </h2>
        <p className="text-[11px] text-muted-foreground">
          Sesje zalogowane przez Ciebie (Start treningu u podopiecznego).
        </p>
        {own.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Brak sesji. Otwórz podopiecznego i uruchom trening.
          </p>
        ) : (
          <ul className="space-y-2">
            {own.slice(0, 30).map((s) => (
              <li
                key={s.id}
                className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs"
              >
                <p className="font-medium text-foreground">
                  {nameByPlan.get(s.planId) || s.clientName || "Podopieczny"}
                </p>
                <p className="text-muted-foreground">
                  {shortDatePL(s.date)}
                  {s.dayName ? ` · ${s.dayName}` : ""} · {(s.exercises ?? []).length} ćw. ·{" "}
                  {Math.round(sessionVolume(clientSessionAsSession(s)))} kg
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function UstawieniaTab({
  userId,
  onRefresh,
}: {
  userId: string;
  onRefresh: () => void;
}) {
  const avail = loadAvailability(userId);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Dostępność i siłownie</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Godziny, lokalizacje i wykluczone dni ustawiasz w module rezerwacji.
        </p>
        {avail ? (
          <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
            <li>
              Siłownie:{" "}
              <span className="text-foreground">
                {(avail.locations ?? []).filter(Boolean).join(", ") || "—"}
              </span>
            </li>
            <li>
              Wyprzedzenie min.:{" "}
              <span className="text-foreground">{avail.minNoticeHours ?? "—"} h</span>
            </li>
            <li>
              Rezerwacja do:{" "}
              <span className="text-foreground">{avail.bookAheadDays ?? "—"} dni</span>
            </li>
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            Brak zapisanej dostępności — uzupełnij w Rezerwacjach.
          </p>
        )}
        <Link
          to="/rezerwacje"
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary"
        >
          <Settings2 className="h-4 w-4" /> Otwórz ustawienia dostępności
        </Link>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <Link to="/narzedzia" className="block text-sm font-semibold text-primary">
          Narzędzia
        </Link>
      </section>

      <button
        type="button"
        onClick={onRefresh}
        className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm text-foreground"
      >
        <RefreshCw className="h-4 w-4" /> Odśwież dane panelu
      </button>
    </div>
  );
}

