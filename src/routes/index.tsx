import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Ban,
  BatteryCharging,
  CalendarDays,
  Camera,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  FileText,
  Mail,
  Pencil,
  Play,
  Plus,
  Copy,
  Save,
  Share2,
  Square,
  Timer,
  Trophy,
  X
} from "lucide-react";
import { toast } from "sonner";
import { AppNav } from "@/components/AppNav";
import {
  activateReceivedPlan,
  dismissPlanBanner,
  getNewReceivedPlanForBanner,
  getTodayDayFromReceived,
  loadReceivedPlans,
  type ReceivedPlan,
} from "@/lib/received-plans";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  WORKOUTS_UPDATED,
  pushPlan,
  stampSession,
  syncNow,
  attachAutoSync,
  flushSync,
  touchUiPrefsLocal,
} from "@/lib/cloud-sync";
import { isPanelCollapsed, setCollapsedPanel } from "@/lib/ui-prefs";
import { ExerciseCard } from "@/components/ExerciseCard";
import {
  copySessionReport,
  exportSessionReportPdf,
  openMailtoReport,
  shareSessionReport,
} from "@/lib/training-report";
import {
  getAssignedTrainer,
  listTrainerTargets,
  sendReportToTrainer,
  type TrainerTarget,
} from "@/lib/client-reports";
import {
  DAY_NAMES,
  DEFAULT_DAY_PLAN,
  daySummary,
  ensureFreshStart,
  daySummaryInsights,
  fileToCompressedDataUrl,
  formatDatePL,
  loadPlan,
  loadSessions,
  loadTemplates,
  planForDate,
  savePlan,
  saveSessions,
  saveTemplates,
  todayISO,
  uid,
  type Exercise,
  type Session,
  type WeekPlan,
} from "@/lib/workout-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dziennik treningowy — serie, ciężary i progres" },
      {
        name: "description",
        content:
          "Zapisuj codzienne treningi: serie, powtórzenia, ciężary i zdjęcia. Estymowany 1RM, rekordy i inteligentne podpowiedzi progresji.",
      },
      { property: "og:title", content: "Dziennik treningowy — serie, ciężary i progres" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content:
          "Codzienny zapis treningów z wykresami, estymowanym 1RM, rekordami i podpowiedziami na następny trening.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [date, setDate] = useState<string>(todayISO());
  const [loaded, setLoaded] = useState(false);
  const [plan, setPlan] = useState<WeekPlan>(() => ({ ...DEFAULT_DAY_PLAN }));
  const [editPlan, setEditPlan] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const [showFloatingTimer, setShowFloatingTimer] = useState(false);
  const { user } = useAuth();
  const [receivedPlans, setReceivedPlans] = useState<ReceivedPlan[]>([]);
  const [planBanner, setPlanBanner] = useState<ReceivedPlan | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [panelTick, setPanelTick] = useState(0);
  const [accountDisplayName, setAccountDisplayName] = useState("");
  const [trainerPickerOpen, setTrainerPickerOpen] = useState(false);
  const [trainerTargets, setTrainerTargets] = useState<TrainerTarget[]>([]);
  const [sendingReport, setSendingReport] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cleanStart = params.get("nowy") === "1";
    const dateParam = params.get("date");
    if (cleanStart || dateParam) {
      params.delete("nowy");
      params.delete("date");
      const q = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (q ? `?${q}` : ""));
    }
    ensureFreshStart();
    try {
      const focus = dateParam || sessionStorage.getItem("training-focus-date");
      if (focus && /^\d{4}-\d{2}-\d{2}$/.test(focus)) {
        setDate(focus);
        sessionStorage.removeItem("training-focus-date");
      }
    } catch {
      /* ignore */
    }
    setSessions(loadSessions());
    setPlan(loadPlan());
    setReceivedPlans(loadReceivedPlans());
    setPlanBanner(getNewReceivedPlanForBanner());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) saveSessions(sessions);
  }, [sessions, loaded]);

  useEffect(() => {
    if (!user) {
      setAccountDisplayName("");
      return;
    }
    let cancelled = false;
    const onUpdated = () => {
      if (cancelled) return;
      // Nie przeładowuj sesji w trakcie wpisywania – inaczej mobile „cofa” cyfry
      const ae = typeof document !== "undefined" ? document.activeElement : null;
      const tag = ae?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || (ae as HTMLElement | null)?.isContentEditable;
      if (typing) {
        setPlan(loadPlan());
        setPanelTick((n) => n + 1);
        return;
      }
      setSessions(loadSessions());
      setPlan(loadPlan());
      setPanelTick((n) => n + 1);
    };
    window.addEventListener(WORKOUTS_UPDATED, onUpdated);
    // Auto-sync: start, online, pagehide, co 3 min – BEZ kasowania chmury
    const stop = attachAutoSync(user.id);

    void (async () => {
      try {
        const { data } = await supabase
          .from("profiles")
          .select("display_name, username")
          .eq("id", user.id)
          .maybeSingle();
        if (cancelled) return;
        const name =
          (data?.display_name || "").trim() ||
          (data?.username || "").trim() ||
          (user.email || "").split("@")[0] ||
          "Konto";
        setAccountDisplayName(name);
      } catch {
        if (!cancelled) {
          setAccountDisplayName(
            (user.email || "").split("@")[0] || "Konto",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener(WORKOUTS_UPDATED, onUpdated);
      stop();
    };
  }, [user]);

  useEffect(() => {
    if (!loaded || !user) return;
    const t = setTimeout(() => {
      void flushSync(user.id);
    }, 1200);
    return () => clearTimeout(t);
  }, [sessions, loaded, user]);

  const session = useMemo(
    () => sessions.find((s) => s.date === date) ?? { date, exercises: [] },
    [sessions, date],
  );

  const setSession = (input: Session) => {
    const next = stampSession(input);
    setSessions((prev) => {
      const exists = prev.some((s) => s.date === next.date);
      const list = exists
        ? prev.map((s) => (s.date === next.date ? next : s))
        : [...prev, next];
      const sorted = list.sort((a, b) => (a.date < b.date ? 1 : -1));
      // Natychmiastowy zapis – zanim sync w tle odczyta localStorage
      saveSessions(sorted);
      return sorted;
    });
  };

  const running = Boolean(session.startTime && !session.endTime);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    const el = statsRef.current;
    if (!el || !running) {
      setShowFloatingTimer(false);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setShowFloatingTimer(!entry.isIntersecting);
      },
      { threshold: 0, rootMargin: "0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [running, date]);

  const elapsedMs = session.startTime
    ? (session.endTime ? new Date(session.endTime).getTime() : now) -
      new Date(session.startTime).getTime()
    : session.durationSec
      ? session.durationSec * 1000
      : 0;

  const formatDuration = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = total % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  };

  const startWorkout = () => {
    setNow(Date.now());
    const next = { ...session, startTime: new Date().toISOString() };
    delete next.endTime;
    delete next.durationSec;
    setSession(next);
    toast.success("Stoper treningu włączony");
  };

  const stopWorkout = () => {
    if (!session.startTime) return;
    const endTime = new Date().toISOString();
    const secs = Math.round(
      (new Date(endTime).getTime() - new Date(session.startTime).getTime()) / 1000,
    );
    const ended = { ...session, endTime, durationSec: secs };
    setSession(ended);
    toast.success(`Pomiar zatrzymany i zapisany – ${formatDuration(secs * 1000)}`);
  };

  const firstWorkout = () => {
    setNow(Date.now());
    const next: Session = {
      ...session,
      startTime: new Date().toISOString(),
      exercises: [{ id: uid(), name: "", sets: [{ reps: 0, weight: 0 }] }],
    };
    delete next.endTime;
    delete next.durationSec;
    setSession(next);
    toast.success("Powodzenia! Stoper włączony");
  };

  const toggleRestDay = () => {
    const next = { ...session, rest: !session.rest, deload: false };
    setSession(next);
    toast.success(next.rest ? "Dzień oznaczony jako „Bez treningu”" : "Dzień znów jest treningowy");
  };

  const toggleDeloadDay = () => {
    const next = { ...session, deload: !session.deload, rest: false };
    setSession(next);
    toast.success(
      next.deload
        ? "Dzień oznaczony jako Deload – trening na ok. 50%"
        : "Deload wyłączony – normalny trening",
    );
  };

  const resetWorkoutTimer = () => {
    const next = { ...session };
    delete next.startTime;
    delete next.endTime;
    delete next.durationSec;
    setSession(next);
  };

  const addExercise = () =>
    setSession({
      ...session,
      exercises: [...session.exercises, { id: uid(), name: "", sets: [{ reps: 0, weight: 0 }] }],
    });

  function moveItem<T>(list: T[], from: number, delta: number): T[] {
    const to = from + delta;
    if (to < 0 || to >= list.length) return list;
    const next = list.slice();
    const [item] = next.splice(from, 1) as [T];
    next.splice(to, 0, item);
    return next;
  }

  const copyLastSame = () => {
    const weekday = new Date(date + "T00:00:00").getDay();
    const prev = sessions
      .filter(
        (s) =>
          s.date < date &&
          plan[new Date(s.date + "T00:00:00").getDay()] === plan[weekday] &&
          s.exercises.length > 0,
      )
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!prev) {
      toast.error("Brak wcześniejszego treningu tego typu");
      return;
    }
    setSession({
      ...session,
      date,
      exercises: prev.exercises.map((e) => ({
        id: uid(),
        name: e.name,
        sets: e.sets.map((s) => ({
          reps: 0,
          weight: 0,
          ...(s.warmup ? { warmup: true } : {}),
          prevReps: s.reps,
          ...(s.timeSec ? { prevTimeSec: s.timeSec } : {}),
          prevWeight: s.weight,
        })),
      })),
    });
    toast.success("Skopiowano układ – w polach widać wyniki z poprzedniego razu");
  };

  const saveAsTemplate = () => {
    if (session.exercises.length === 0) return;
    const list = loadTemplates();
    const tpl = {
      id: uid(),
      name: `${planForDate(date, plan)} ${date}`,
      exercises: session.exercises.map((e) => ({
        name: e.name,
        sets: e.sets.map((s) => ({ ...s })),
      })),
    };
    saveTemplates([...list, tpl]);
    toast.success("Zapisano jako szablon (zakładka Narzędzia)");
  };

  const handleSessionPhoto = async (file?: File) => {
    if (!file) return;
    setSession({ ...session, photo: await fileToCompressedDataUrl(file) });
  };

  const summary = useMemo(() => daySummary(sessions, date, plan), [sessions, date, plan]);
  const noProgress = Boolean(session.rest || session.deload);
  const insights = useMemo(
    () => daySummaryInsights(sessions, date, plan),
    [sessions, date, plan],
  );

  const activeReceived = receivedPlans[0] ?? null;
  const todayFromPlan = activeReceived ? getTodayDayFromReceived(activeReceived) : null;

  const reportMeta = useMemo(() => {
    const planName = activeReceived?.name || activeReceived?.sourceLabel;
    return {
      athleteName: accountDisplayName || undefined,
      trainerHint: planName || undefined,
    };
  }, [activeReceived, accountDisplayName]);

  const canReport =
    !session.rest &&
    session.exercises.some(
      (e) => e.name.trim() || e.sets.some((s) => s.weight > 0 || s.reps > 0),
    );

  void panelTick;
  const noteCollapsed = isPanelCollapsed("training-note", true);
  const summaryCollapsed = isPanelCollapsed("training-summary", false);
  const weekCollapsed = isPanelCollapsed("training-week", false);

  const toggleTrainingPanel = (id: string, currentlyCollapsed: boolean) => {
    setCollapsedPanel(id, !currentlyCollapsed);
    touchUiPrefsLocal();
    setPanelTick((n) => n + 1);
    if (user?.id) void flushSync(user.id);
  };

  const startFromReceivedToday = () => {
    if (!activeReceived) return;
    const { todayFilled } = activateReceivedPlan(activeReceived);
    setSessions(loadSessions());
    setPlan(loadPlan());
    setReceivedPlans(loadReceivedPlans());
    toast.success(
      todayFilled
        ? "Wstawiono trening z planu na dziś"
        : "Aktywowano plan — sprawdź rozkład tygodnia",
    );
  };

  return (
    <main className="min-h-screen bg-background pb-24">
      <header
        className="border-b border-border px-4 pb-6 pt-8"
        style={{ backgroundImage: "var(--gradient-hero)" }}
      >
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-2 text-primary">
            <Dumbbell className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
              Dziennik treningowy
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-foreground">
            {planForDate(date, plan)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{formatDatePL(date)}</p>

          {planBanner ? (
            <div className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3">
              <p className="text-sm font-semibold text-foreground">
                Trener zaktualizował plan
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                „{planBanner.name}” — możesz zobaczyć zmiany i aktywować plan.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    activateReceivedPlan(planBanner);
                    setSessions(loadSessions());
                    setPlan(loadPlan());
                    dismissPlanBanner(planBanner.id);
                    setPlanBanner(null);
                    setReceivedPlans(loadReceivedPlans());
                    toast.success("Plan aktywowany");
                  }}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                >
                  Aktywuj plan
                </button>
                <Link
                  to="/narzedzia"
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground"
                >
                  Zobacz w Narzędziach
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    dismissPlanBanner(planBanner.id);
                    setPlanBanner(null);
                  }}
                  className="rounded-lg px-2 py-1.5 text-xs text-muted-foreground"
                >
                  Ukryj
                </button>
              </div>
            </div>
          ) : null}

          {todayFromPlan && session.exercises.length === 0 && !session.rest ? (
            <button
              type="button"
              onClick={startFromReceivedToday}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-sm font-semibold text-primary-foreground"
            >
              <Play className="h-5 w-5" /> Zacznij trening z planu
              {todayFromPlan.weekday || todayFromPlan.name
                ? ` (${todayFromPlan.weekday || todayFromPlan.name})`
                : ""}
            </button>
          ) : null}

          {activeReceived ? (
            <div className="mt-3 rounded-xl border border-border bg-card/80 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Mój plan
              </p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{activeReceived.name}</p>
              <p className="text-[11px] text-muted-foreground">
                {(activeReceived.days || []).filter((d) => (d.exercises || []).length > 0).length} dni
                z ćwiczeniami
                {activeReceived.trainingDays?.length
                  ? ` · ${activeReceived.trainingDays.join(", ")}`
                  : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startFromReceivedToday}
                  className="rounded-lg bg-primary/15 px-2.5 py-1.5 text-[11px] font-semibold text-primary"
                >
                  Trening z planu
                </button>
                <Link
                  to="/narzedzia"
                  className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-foreground"
                >
                  Szczegóły planu
                </Link>
              </div>
            </div>
          ) : null}

          <div ref={statsRef}>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
              <Timer className={`h-4 w-4 ${running ? "text-primary" : "text-muted-foreground"}`} />
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Czas treningu
                </p>
                <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
                  {formatDuration(elapsedMs)}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {running ? (
                  <button
                    onClick={stopWorkout}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    <Square className="h-3.5 w-3.5" /> Zakończ
                  </button>
                ) : (
                  <button
                    onClick={startWorkout}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    <Play className="h-3.5 w-3.5" />{" "}
                    {session.endTime || session.durationSec ? "Nowy pomiar" : "Start"}
                  </button>
                )}
                {session.startTime ? (
                  <button
                    onClick={resetWorkoutTimer}
                    className="rounded-xl border border-border px-2.5 py-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Wyzeruj
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label="Ćwiczenia" value={String(session.exercises.length)} />
              <Stat
                label="Objętość"
                value={`${Math.round(summary.volume).toLocaleString("pl-PL")} kg`}
                sub={
                  noProgress
                    ? session.rest
                      ? "dzień wolny"
                      : "deload"
                    : summary.pct != null && summary.compareVolume > 0
                      ? (
                          <>
                            {`${summary.compareVolume - summary.prevVolume >= 0 ? "+" : "−"}${Math.abs(
                              Math.round(summary.compareVolume - summary.prevVolume),
                            ).toLocaleString("pl-PL")} kg`}
                            <span className="sm:hidden">
                              {` · ${summary.pct > 0 ? "+" : ""}${summary.pct.toFixed(1)}%`}
                            </span>
                          </>
                        )
                      : undefined
                }
                subTone={
                  noProgress || summary.pct == null
                    ? ""
                    : summary.compareVolume - summary.prevVolume >= 0
                      ? "text-success"
                      : "text-danger"
                }
              />
              <Stat
                label="Progres dnia"
                value={
                  noProgress || summary.pct === null
                    ? "—"
                    : `${summary.pct > 0 ? "+" : ""}${summary.pct.toFixed(1)}%`
                }
                tone={
                  noProgress || summary.pct === null
                    ? ""
                    : summary.pct >= 0
                      ? "text-success"
                      : "text-danger"
                }
                className="hidden sm:block"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="relative inline-flex cursor-pointer select-none items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:border-primary">
              <CalendarDays className="pointer-events-none h-4 w-4 shrink-0 text-primary" />
              <span className="pointer-events-none font-medium">
                {(() => {
                  const [y, m, d] = date.split("-");
                  return `${d}.${m}.${y}`;
                })()}
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                style={{ colorScheme: "dark" }}
              />
            </div>
            <button
              onClick={copyLastSame}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:border-primary"
            >
              <Copy className="h-4 w-4" /> Skopiuj poprzedni
            </button>
            <button
              onClick={saveAsTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:border-primary"
            >
              <Save className="h-4 w-4" /> Zapisz szablon
            </button>
            <button
              onClick={toggleRestDay}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition-colors ${
                session.rest
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground hover:border-primary"
              }`}
            >
              <Ban className="h-4 w-4" /> Bez treningu
            </button>
            <button
              onClick={toggleDeloadDay}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition-colors ${
                session.deload
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground hover:border-primary"
              }`}
            >
              <BatteryCharging className="h-4 w-4" /> Deload
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-2xl px-4 py-6">
        <h2 className="sr-only">Ćwiczenia dnia</h2>
        {session.rest ? (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-primary/40 bg-card p-4 text-sm text-foreground">
            <Ban className="h-4 w-4 shrink-0 text-primary" />
            Ten dzień jest oznaczony jako <strong>bez treningu</strong>. Odznacz przycisk „Bez
            treningu”, żeby wrócić do zapisywania ćwiczeń.
          </div>
        ) : null}
        {session.deload && !session.rest ? (
          <div className="mb-4 flex items-start gap-2 rounded-2xl border border-primary/40 bg-primary/5 p-4 text-sm text-foreground">
            <BatteryCharging className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              Dzień <strong>deload</strong> – trenuj na ok. <strong>50%</strong> zwykłego obciążenia
              dla regeneracji. Ten dzień nie jest porównywany z poprzednimi treningami i nie liczy się
              do progresu.
            </span>
          </div>
        ) : null}

        <div className={session.rest ? "hidden" : "space-y-4"}>
          {session.exercises.map((ex, i) => (
            <ExerciseCard
              key={ex.id}
              index={i}
              exercise={ex}
              date={date}
              sessions={sessions}
              onChange={(next: Exercise) =>
                setSession({
                  ...session,
                  exercises: session.exercises.map((e) => (e.id === ex.id ? next : e)),
                })
              }
              onRemove={() =>
                setSession({
                  ...session,
                  exercises: session.exercises.filter((e) => e.id !== ex.id),
                })
              }
              onMoveUp={() =>
                setSession({
                  ...session,
                  exercises: moveItem(session.exercises, i, -1),
                })
              }
              onMoveDown={() =>
                setSession({
                  ...session,
                  exercises: moveItem(session.exercises, i, 1),
                })
              }
              canMoveUp={i > 0}
              canMoveDown={i < session.exercises.length - 1}
            />
          ))}
        </div>

        {!session.rest && session.exercises.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card/60 p-8 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
              <Dumbbell className="h-7 w-7 text-primary" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-foreground">
              Zacznij zapisywać swoje treningi
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Dodaj ćwiczenia, serie i ciężary — statystyki, rekordy i wykresy pojawią się same.
            </p>
            <button
              onClick={firstWorkout}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-4 text-base font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-opacity hover:opacity-90 sm:w-auto"
            >
              <Play className="h-5 w-5" /> Rozpocznij pierwszy trening
            </button>
            <div className="mt-5 grid grid-cols-3 gap-2 text-left">
              <Stat label="Objętość" value="0 kg" />
              <Stat label="Treningi" value="0" />
              <Stat label="Rekordy" value="0" />
            </div>
          </div>
        ) : (
          <button
            onClick={addExercise}
            className={`${session.rest ? "hidden " : ""}mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90`}
          >
            <Plus className="h-4 w-4" /> Dodaj ćwiczenie
          </button>
        )}

        {/* Raport → Notatka (domyślnie zwinięta) → Podsumowanie → Rozkład — zwijanie w ui_prefs + sync */}
        {canReport ? (
          <div className="mt-6 rounded-2xl border border-primary/30 bg-card p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-foreground">Raport treningowy</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Podsumowanie ćwiczeń, objętości i notatek — pobierz PDF albo wyślij trenerowi.
                </p>
              </div>
            </div>

            {!reportOpen ? (
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="mt-3 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
              >
                Generuj raport
              </button>
            ) : (
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const fileName = exportSessionReportPdf(session, plan, reportMeta);
                      toast.success(
                        fileName
                          ? `PDF: zapisz jako „${fileName}” (drukuj → Zapisz jako PDF)`
                          : 'Otwarto podgląd PDF — wybierz „Zapisz jako PDF”',
                      );
                    } catch (e) {
                      toast.error(
                        e instanceof Error ? e.message : "Nie udało się otworzyć raportu PDF",
                      );
                    }
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 py-2.5 text-sm font-medium text-foreground hover:border-primary"
                >
                  <FileText className="h-4 w-4 text-primary" /> Pobierz PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      if (!user?.id) {
                        toast.error("Zaloguj się, żeby wysłać raport trenerowi");
                        return;
                      }
                      try {
                        const targets = await listTrainerTargets(user.id);
                        setTrainerTargets(targets);
                        const assigned = getAssignedTrainer(targets);
                        if (assigned && targets.filter((x) => x.source === "assigned").length === 1) {
                          setSendingReport(true);
                          const res = await sendReportToTrainer({
                            session,
                            plan,
                            meta: reportMeta,
                            target: assigned,
                            clientUserId: user.id,
                          });
                          setSendingReport(false);
                          if (res.ok) {
                            toast.success(`Wysłano raport do: ${assigned.trainerName}`);
                          } else {
                            toast.error(res.error || "Nie udało się wysłać");
                          }
                          return;
                        }
                        if (targets.length === 0) {
                          // brak listy — klasyczne udostępnianie
                          const r = await shareSessionReport(session, plan, reportMeta);
                          if (r === "shared") toast.success("Raport udostępniony");
                          else if (r === "copied")
                            toast.success("Skopiowano raport — wklej do czatu z trenerem");
                          return;
                        }
                        setTrainerPickerOpen(true);
                      } catch {
                        setSendingReport(false);
                        toast.error("Nie udało się przygotować listy trenerów");
                      }
                    })();
                  }}
                  disabled={sendingReport}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 py-2.5 text-sm font-medium text-foreground hover:border-primary disabled:opacity-60"
                >
                  <Share2 className="h-4 w-4 text-primary" />{" "}
                  {sendingReport ? "Wysyłanie…" : "Wyślij do trenera"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      try {
                        await copySessionReport(session, plan, reportMeta);
                        toast.success("Raport skopiowany do schowka");
                      } catch {
                        toast.error("Brak dostępu do schowka");
                      }
                    })();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  <Copy className="h-4 w-4" /> Kopiuj tekst raportu
                </button>
                <button
                  type="button"
                  onClick={() => openMailtoReport(session, plan, reportMeta)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  <Mail className="h-4 w-4" /> Wyślij e-mailem
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="w-full py-1.5 text-xs text-muted-foreground"
                >
                  Zwiń
                </button>
              </div>
            )}
          </div>
        ) : null}

        <div className="mt-6 rounded-2xl border border-border bg-card p-4">
          <button
            type="button"
            onClick={() => toggleTrainingPanel("training-note", noteCollapsed)}
            className="flex w-full items-center gap-2 text-left"
            aria-expanded={!noteCollapsed}
          >
            {noteCollapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <h2 className="text-sm font-semibold text-foreground">Notatka do treningu</h2>
            {noteCollapsed && session.note?.trim() ? (
              <span className="ml-auto truncate text-[11px] text-muted-foreground max-w-[45%]">
                {session.note.trim()}
              </span>
            ) : null}
          </button>
          {!noteCollapsed ? (
            <div className="mt-2">
              <textarea
                value={session.note ?? ""}
                onChange={(e) => setSession({ ...session, note: e.target.value })}
                placeholder="Samopoczucie, sen, technika, plan na następny raz…"
                rows={3}
                className="w-full resize-none rounded-xl border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
              />
              {session.photo ? (
                <div className="relative mt-2 overflow-hidden rounded-xl border border-border">
                  <img
                    src={session.photo}
                    alt="Zdjęcie z treningu"
                    loading="lazy"
                    className="max-h-72 w-full object-cover"
                  />
                  <button
                    onClick={() => {
                      const { photo: _p, ...rest } = session;
                      setSession(rest);
                    }}
                    aria-label="Usuń zdjęcie treningu"
                    className="absolute right-2 top-2 rounded-full bg-background/80 p-1.5 backdrop-blur"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => photoRef.current?.click()}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-3 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                >
                  <Camera className="h-4 w-4" /> Zdjęcie do całego treningu
                </button>
              )}
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleSessionPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          ) : null}
        </div>

        <div className="mt-6 rounded-2xl border border-primary/40 bg-card p-4">
          <button
            type="button"
            onClick={() => toggleTrainingPanel("training-summary", summaryCollapsed)}
            className="flex w-full items-center gap-2 text-left"
            aria-expanded={!summaryCollapsed}
          >
            {summaryCollapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-primary" />
            )}
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Trophy className="h-4 w-4" /> Podsumowanie dnia
            </h2>
          </button>
          {!summaryCollapsed ? (
            <ul className="mt-3 space-y-2.5">
              {insights.map((line, i) => (
                <li
                  key={i}
                  className={`text-sm leading-snug ${
                    line.tone === "good"
                      ? "text-success"
                      : line.tone === "bad"
                        ? "text-danger"
                        : "text-foreground"
                  }`}
                >
                  {line.label ? (
                    <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {line.label}
                    </span>
                  ) : null}
                  {line.text}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => toggleTrainingPanel("training-week", weekCollapsed)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              aria-expanded={!weekCollapsed}
            >
              {weekCollapsed ? (
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Rozkład tygodnia
              </h2>
            </button>
            {!weekCollapsed ? (
              <button
                onClick={() => setEditPlan((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs text-foreground transition-colors hover:border-primary"
              >
                <Pencil className="h-3.5 w-3.5" /> {editPlan ? "Gotowe" : "Edytuj"}
              </button>
            ) : null}
          </div>
          {!weekCollapsed ? (
            <>
              <ul className="mt-3 space-y-1.5">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <li key={d} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">{DAY_NAMES[d]}</span>
                    {editPlan ? (
                      <input
                        value={plan[d] ?? ""}
                        onChange={(e) => {
                          const next = { ...plan, [d]: e.target.value };
                          setPlan(next);
                          savePlan(next);
                          if (user)
                            void pushPlan(user.id, next).catch(() =>
                              toast.warning(
                                "Rozkład zapisany na urządzeniu, ale nie w chmurze.",
                              ),
                            );
                        }}
                        placeholder="np. Klata i plecy"
                        className="w-48 rounded-lg border border-input bg-secondary px-2 py-1 text-right text-sm outline-none focus:border-primary"
                      />
                    ) : (
                      <span className="font-medium text-foreground">{plan[d]}</span>
                    )}
                  </li>
                ))}
              </ul>
              {editPlan ? (
                <button
                  type="button"
                  onClick={() => {
                    setPlan({ ...DEFAULT_DAY_PLAN });
                    savePlan({ ...DEFAULT_DAY_PLAN });
                    if (user)
                      void pushPlan(user.id, { ...DEFAULT_DAY_PLAN }).catch(() =>
                        toast.warning("Rozkład zapisany na urządzeniu, ale nie w chmurze."),
                      );
                  }}
                  className="mt-3 text-xs text-muted-foreground hover:text-foreground"
                >
                  Przywróć domyślny rozkład
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </section>

      {running && showFloatingTimer ? (
        <div className="fixed inset-x-0 top-0 z-40 border-b border-border/80 bg-card/95 pt-[env(safe-area-inset-top)] shadow-md backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-2">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            <p className="min-w-0 flex-1 truncate font-mono text-sm font-semibold tabular-nums text-foreground">
              <span className="text-base font-bold">{formatDuration(elapsedMs)}</span>
              <span className="mx-1.5 text-muted-foreground">·</span>
              <span>{Math.round(summary.volume).toLocaleString("pl-PL")} kg</span>
              <span className="mx-1.5 text-muted-foreground">·</span>
              <span
                className={
                  noProgress || summary.pct === null
                    ? "text-muted-foreground"
                    : summary.pct >= 0
                      ? "text-success"
                      : "text-danger"
                }
              >
                {noProgress || summary.pct === null
                  ? "—"
                  : `${summary.pct > 0 ? "+" : ""}${summary.pct.toFixed(1)}%`}
              </span>
              <span className="mx-1.5 text-muted-foreground">·</span>
              <span>{session.exercises.length} ćw.</span>
            </p>
            <button
              type="button"
              onClick={stopWorkout}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
          </div>
        </div>
      ) : null}

      {trainerPickerOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={() => setTrainerPickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Wyślij raport
            </p>
            <h2 className="mt-1 text-lg font-bold text-foreground">Wybierz trenera</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Raport trafi do panelu trenera (Sesje). Przy jednym przypisanym trenerze wysyłka jest
              automatyczna.
            </p>
            <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {trainerTargets.map((tr) => (
                <li key={tr.trainerId + (tr.planId || "")}>
                  <button
                    type="button"
                    disabled={sendingReport}
                    onClick={() => {
                      void (async () => {
                        if (!user?.id) return;
                        setSendingReport(true);
                        try {
                          const res = await sendReportToTrainer({
                            session,
                            plan,
                            meta: reportMeta,
                            target: tr,
                            clientUserId: user.id,
                          });
                          if (res.ok) {
                            toast.success(`Wysłano raport do: ${tr.trainerName}`);
                            setTrainerPickerOpen(false);
                          } else {
                            toast.error(res.error || "Nie udało się wysłać");
                          }
                        } catch {
                          toast.error("Błąd wysyłki raportu");
                        } finally {
                          setSendingReport(false);
                        }
                      })();
                    }}
                    className="flex w-full flex-col items-start rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-left hover:border-primary"
                  >
                    <span className="text-sm font-semibold text-foreground">{tr.trainerName}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {tr.source === "assigned"
                        ? "Przypisany (plan)"
                        : tr.source === "booking"
                          ? "Z rezerwacji"
                          : "Dostępny publicznie"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  try {
                    const r = await shareSessionReport(session, plan, reportMeta);
                    if (r === "shared") toast.success("Raport udostępniony poza aplikacją");
                    else if (r === "copied") toast.success("Skopiowano raport do schowka");
                    setTrainerPickerOpen(false);
                  } catch {
                    toast.error("Nie udało się udostępnić");
                  }
                })();
              }}
              className="mt-3 w-full rounded-xl border border-dashed border-border py-2 text-xs text-muted-foreground"
            >
              Albo udostępnij / skopiuj poza aplikacją
            </button>
            <button
              type="button"
              onClick={() => setTrainerPickerOpen(false)}
              className="mt-2 w-full py-1.5 text-xs text-muted-foreground"
            >
              Anuluj
            </button>
          </div>
        </div>
      ) : null}

      <AppNav />
    </main>
  );
}

function Stat({
  label,
  value,
  tone = "",
  sub,
  subTone = "",
  className = "",
}: {
  label: string;
  value: string;
  tone?: string;
  sub?: ReactNode;
  subTone?: string;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-border bg-card px-3 py-2 ${className}`.trim()}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-lg font-bold tabular-nums ${tone || "text-foreground"}`}>
        <span>{value}</span>
        {sub ? (
          <span className={`text-[11px] font-semibold leading-none ${subTone || "text-muted-foreground"}`}>
            {sub}
          </span>
        ) : null}
      </p>
    </div>
  );
}
