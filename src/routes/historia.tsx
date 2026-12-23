import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import {
  BarChart3,
  ChevronDown,
  CalendarDays,
  Dumbbell,
  Search,
  Trophy,
  Repeat2,
  ExternalLink,
} from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { ExerciseChart } from "@/components/ExerciseChart";
import {
  allExerciseNames,
  best1RM,
  exerciseHistory,
  formatDatePL,
  loadSessions,
  loadPlan,
  loadTemplates,
  saveTemplates,
  saveSessions,
  workingSets,
  volume,
  topWeight,
  sessionVolume,
  previousSameTypeSession,
  planForDate,
  prFlags,
  isNormalTrainingSession,
  todayISO,
  uid,
  type Session,
  formatRepsOrTime,
  type WeekPlan,
} from "@/lib/workout-store";
import { toast } from "sonner";

const searchSchema = z.object({
  ex: fallback(z.string(), "").default(""),
  dni: fallback(z.number(), 0).default(0),
  tryb: fallback(z.enum(["cwiczenie", "sesje"]), "cwiczenie").default("cwiczenie"),
});

export const Route = createFileRoute("/historia")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Historia — sesje i progres" },
      {
        name: "description",
        content:
          "Historia treningów: lista sesji, porównanie z poprzednim dniem tego typu, wykresy ćwiczeń i rekordy.",
      },
    ],
  }),
  component: HistoryPage,
});

const RANGES = [
  { label: "7 dni", value: 7 },
  { label: "30 dni", value: 30 },
  { label: "Ten miesiąc", value: -1 },
  { label: "90 dni", value: 90 },
  { label: "Wszystko", value: 0 },
];

function inRange(date: string, dni: number): boolean {
  if (dni === 0) return true;
  const d = new Date(date + "T12:00:00");
  const now = new Date();
  if (dni === -1) {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - dni);
  return d >= cutoff;
}

function sessionHasPr(sessions: Session[], s: Session): boolean {
  return s.exercises.some((ex) => ex.name.trim() && prFlags(sessions, s.date, ex).any);
}

function openTrainingOnDate(date: string) {
  try {
    sessionStorage.setItem("training-focus-date", date);
  } catch {
    /* ignore */
  }
  window.location.href = `/?date=${encodeURIComponent(date)}`;
}

function HistoryPage() {
  const { ex, dni, tryb } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [sessions, setSessions] = useState<Session[]>([]);
  const [plan, setPlan] = useState<WeekPlan>(() => loadPlan());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sessionQuery, setSessionQuery] = useState("");
  const [onlyPr, setOnlyPr] = useState(false);
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(() => new Set());
  const [collapsedSessions, setCollapsedSessions] = useState<Set<string>>(() => new Set());
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSessions(loadSessions());
    setPlan(loadPlan());
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [pickerOpen]);

  const mode = tryb === "sesje" ? "sesje" : "cwiczenie";

  const setMode = (m: "cwiczenie" | "sesje") => {
    void navigate({
      search: (prev) => ({ ...prev, tryb: m }),
    });
  };

  const setDni = (v: number) => {
    void navigate({ search: (prev) => ({ ...prev, dni: v }) });
  };

  const setEx = (name: string) => {
    void navigate({ search: (prev) => ({ ...prev, ex: name }) });
    setPickerOpen(false);
    setQuery("");
  };

  const names = useMemo(() => allExerciseNames(sessions), [sessions]);
  const filteredNames = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return names;
    return names.filter((n) => n.toLowerCase().includes(q));
  }, [names, query]);

  const selected = ex && names.includes(ex) ? ex : names[0] || "";

  const history = useMemo(() => {
    if (!selected) return [];
    return exerciseHistory(sessions, selected, { includeAll: true }).filter((h) =>
      inRange(h.date, dni),
    );
  }, [sessions, selected, dni]);

  const filteredHistory = useMemo(() => {
    if (!onlyPr) return history;
    return history.filter((h) => {
      const sess = sessions.find((s) => s.date === h.date);
      const exObj = sess?.exercises.find(
        (e) => e.name.trim().toLowerCase() === selected.trim().toLowerCase(),
      );
      if (!exObj) return false;
      return prFlags(sessions, h.date, exObj).any;
    });
  }, [history, onlyPr, sessions, selected]);

  const stats = useMemo(() => {
    if (!filteredHistory.length) {
      return { bestTop: 0, bestE1rm: 0, bestVol: 0, count: 0 };
    }
    let bestTop = 0;
    let bestE1rm = 0;
    let bestVol = 0;
    for (const h of filteredHistory) {
      bestTop = Math.max(bestTop, h.top);
      bestE1rm = Math.max(bestE1rm, best1RM(h.sets));
      bestVol = Math.max(bestVol, h.volume);
    }
    return { bestTop, bestE1rm, bestVol, count: filteredHistory.length };
  }, [filteredHistory]);

  const sessionList = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    return sessions
      .filter((s) => inRange(s.date, dni))
      .filter((s) => {
        if (!q) return true;
        if ((s.note || "").toLowerCase().includes(q)) return true;
        if (planForDate(s.date, plan).toLowerCase().includes(q)) return true;
        return s.exercises.some((e) => e.name.toLowerCase().includes(q));
      })
      .filter((s) => {
        if (onlyPr) return sessionHasPr(sessions, s);
        return true;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [sessions, dni, sessionQuery, onlyPr, plan]);

  const freq = useMemo(() => {
    const normal = sessions.filter(
      (s) => inRange(s.date, dni === 0 ? 30 : dni === -1 ? 30 : dni) && isNormalTrainingSession(s) && sessionVolume(s) > 0,
    );
    const days = dni === 0 ? 30 : dni === -1 ? new Date().getDate() : dni;
    const weeks = Math.max(1, days / 7);
    return {
      count: normal.length,
      perWeek: normal.length / weeks,
    };
  }, [sessions, dni]);

  const toggleDay = (date: string) => {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const toggleSession = (date: string) => {
    setCollapsedSessions((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const repeatSessionToday = (s: Session) => {
    const today = todayISO();
    const clone: Session = {
      date: today,
      exercises: s.exercises.map((ex) => ({
        ...ex,
        id: uid(),
        sets: ex.sets.map((set) => ({ ...set })),
      })),
      note: s.note,
      rest: s.rest,
      deload: s.deload,
    };
    const all = loadSessions();
    const list = all.some((x) => x.date === today)
      ? all.map((x) => (x.date === today ? clone : x))
      : [...all, clone];
    saveSessions(list.sort((a, b) => (a.date < b.date ? 1 : -1)));
    setSessions(loadSessions());
    toast.success("Skopiowano trening na dziś — otwórz zakładkę Trening");
  };

  const saveAsTemplate = (s: Session) => {
    const name = `${planForDate(s.date, plan) || "Trening"} · ${s.date}`;
    const tpl = {
      id: uid(),
      name,
      exercises: s.exercises
        .filter((e) => e.name.trim())
        .map((e) => ({
          name: e.name,
          sets: e.sets.map((set) => ({
            reps: set.reps,
            weight: set.weight,
            warmup: set.warmup,
            timeSec: set.timeSec,
            restSec: set.restSec,
            note: set.note,
          })),
          coachRange: e.coachRange,
          coachRest: e.coachRest,
          coachNote: e.coachNote,
        })),
    };
    if (!tpl.exercises.length) {
      toast.error("Brak ćwiczeń do szablonu");
      return;
    }
    const templates = loadTemplates().filter((t) => t.name !== tpl.name);
    saveTemplates([tpl, ...templates]);
    toast.success(`Zapisano szablon „${tpl.name}”`);
  };

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="border-b border-border px-4 pb-4 pt-8">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-2 text-primary">
            <BarChart3 className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-[0.15em]">Historia</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-foreground">Sesje i progres</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lista treningów albo historia jednego ćwiczenia — z porównaniem i rekordami.
          </p>

          {/* Tryb */}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("sesje")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold ${
                mode === "sesje"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Sesje
            </button>
            <button
              type="button"
              onClick={() => setMode("cwiczenie")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold ${
                mode === "cwiczenie"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              <Dumbbell className="h-3.5 w-3.5" />
              Ćwiczenie
            </button>
          </div>

          {/* Zakres */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setDni(r.value)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  dni === r.value
                    ? "bg-primary/20 text-primary"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <input
                type="checkbox"
                checked={onlyPr}
                onChange={(e) => setOnlyPr(e.target.checked)}
                className="rounded border-border"
              />
              Tylko z PR
            </label>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              ~{freq.perWeek.toFixed(1)} treningów / tydz. · {freq.count} w okresie
            </span>
          </div>
        </div>
      </header>

      {mode === "cwiczenie" ? (
        <>
          <section className="mx-auto max-w-2xl px-4 py-4">
            <div ref={pickerRef} className="relative">
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-left"
              >
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Ćwiczenie
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {selected || "Wybierz ćwiczenie"}
                  </p>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${
                    pickerOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {pickerOpen ? (
                <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-2xl border border-border bg-card p-2 shadow-lg">
                  <div className="sticky top-0 mb-1 flex items-center gap-2 rounded-xl bg-secondary px-2 py-1.5">
                    <Search className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Szukaj…"
                      className="w-full bg-transparent text-sm outline-none"
                      autoFocus
                    />
                  </div>
                  {filteredNames.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEx(n)}
                      className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                        n === selected
                          ? "bg-primary/15 font-semibold text-primary"
                          : "text-foreground hover:bg-secondary"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  {filteredNames.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground">Brak wyników</p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {selected ? (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Box label="Rekord ciężaru" value={`${stats.bestTop} kg`} />
                <Box label="Rekord 1RM" value={`${stats.bestE1rm.toFixed(1)} kg`} />
                <Box label="Najlepsza obj." value={`${Math.round(stats.bestVol)} kg`} />
                <Box label="Wystąpień" value={String(stats.count)} />
              </div>
            ) : null}
          </section>

          {selected && filteredHistory.length > 0 ? (
            <section className="mx-auto max-w-2xl px-4 pb-2">
              <div className="rounded-2xl border border-border bg-card p-3">
                <ExerciseChart history={filteredHistory} />
              </div>
            </section>
          ) : null}

          <section className="mx-auto max-w-2xl px-4 pb-6">
            <ul className="space-y-2">
              {[...filteredHistory].reverse().map((h) => {
                const isCollapsed = collapsedDays.has(h.date);
                const sess = sessions.find((s) => s.date === h.date);
                const exObj = sess?.exercises.find(
                  (e) => e.name.trim().toLowerCase() === selected.trim().toLowerCase(),
                );
                const flags = exObj ? prFlags(sessions, h.date, exObj) : null;
                return (
                  <li key={h.date} className="rounded-2xl border border-border bg-card">
                    <button
                      type="button"
                      onClick={() => toggleDay(h.date)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-semibold text-foreground">
                            {formatDatePL(h.date)}
                          </p>
                          {flags?.any ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              <Trophy className="h-3 w-3" /> PR
                            </span>
                          ) : null}
                          {sess?.deload ? (
                            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              deload
                            </span>
                          ) : null}
                        </div>
                        {isCollapsed ? (
                          <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                            {workingSets(h.sets).length} serii · {Math.round(h.volume)} kg · max{" "}
                            {h.top} kg
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          1RM {best1RM(h.sets).toFixed(1)} kg
                        </p>
                        <ChevronDown
                          className={`h-4 w-4 text-muted-foreground transition-transform ${
                            isCollapsed ? "" : "rotate-180"
                          }`}
                        />
                      </div>
                    </button>

                    {!isCollapsed ? (
                      <div className="border-t border-border px-4 pb-4 pt-2">
                        <ul className="space-y-0.5">
                          {h.sets.map((s, i) => (
                            <li key={i} className="text-xs tabular-nums text-muted-foreground">
                              {s.warmup ? "W-up" : `${i + 1}-`} {formatRepsOrTime(s)}×{s.weight}{" "}
                              kg
                              {s.note ? ` · ${s.note}` : ""}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
                          {workingSets(h.sets).length} serii roboczych · {Math.round(h.volume)} kg
                          objętości · max {h.top} kg
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openTrainingOnDate(h.date)}
                            className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-semibold text-foreground"
                          >
                            <ExternalLink className="h-3 w-3" /> Otwórz dzień
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
              {filteredHistory.length === 0 ? (
                <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Brak zapisów w wybranym zakresie.
                </li>
              ) : null}
            </ul>
          </section>
        </>
      ) : (
        <section className="mx-auto max-w-2xl space-y-3 px-4 py-4">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={sessionQuery}
              onChange={(e) => setSessionQuery(e.target.value)}
              placeholder="Szukaj: ćwiczenie, dzień planu, notatka…"
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <ul className="space-y-2">
            {sessionList.map((s) => {
              const collapsed = !collapsedSessions.has(s.date); // domyślnie zwinięte
              const vol = sessionVolume(s);
              const label = planForDate(s.date, plan);
              const prev = previousSameTypeSession(sessions, s.date, plan);
              const prevVol = prev ? sessionVolume(prev) : 0;
              const deltaPct =
                prevVol > 0 ? ((vol - prevVol) / prevVol) * 100 : null;
              const hasPr = sessionHasPr(sessions, s);
              const exCount = s.exercises.filter((e) => e.name.trim()).length;

              return (
                <li key={s.date} className="rounded-2xl border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => toggleSession(s.date)}
                    className="flex w-full items-start justify-between gap-2 px-4 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-foreground">
                          {formatDatePL(s.date)}
                        </p>
                        {hasPr ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            <Trophy className="h-3 w-3" /> PR
                          </span>
                        ) : null}
                        {s.deload ? (
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            deload
                          </span>
                        ) : null}
                        {s.rest ? (
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            rest
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {label || "Trening"}
                        {s.note?.trim() ? ` · ${s.note.trim().slice(0, 40)}` : ""}
                      </p>
                      <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                        {Math.round(vol).toLocaleString("pl-PL")} kg · {exCount} ćw.
                        {deltaPct !== null ? (
                          <span
                            className={
                              deltaPct > 5
                                ? " text-success"
                                : deltaPct < -10
                                  ? " text-danger"
                                  : ""
                            }
                          >
                            {" "}
                            · vs poprz. {deltaPct >= 0 ? "+" : ""}
                            {deltaPct.toFixed(0)}%
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <ChevronDown
                      className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        collapsed ? "" : "rotate-180"
                      }`}
                    />
                  </button>

                  {!collapsed ? (
                    <div className="space-y-2 border-t border-border px-4 pb-4 pt-2">
                      {prev ? (
                        <p className="text-[11px] text-muted-foreground">
                          Poprzedni ten sam typ: {formatDatePL(prev.date)} ·{" "}
                          {Math.round(prevVol).toLocaleString("pl-PL")} kg
                          {deltaPct !== null
                            ? ` (${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(0)}% objętości)`
                            : ""}
                        </p>
                      ) : null}
                      <ul className="space-y-2">
                        {s.exercises.map((ex, i) => {
                          const v = volume(ex.sets, ex.name);
                          const top = topWeight(ex.sets);
                          const flags = prFlags(sessions, s.date, ex);
                          return (
                            <li
                              key={ex.id || i}
                              className="rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-medium text-foreground">
                                  {i + 1}. {ex.name || "—"}
                                </p>
                                {flags.any ? (
                                  <span className="shrink-0 text-[10px] font-semibold text-primary">
                                    PR
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                                {workingSets(ex.sets)
                                  .map((set) => `${formatRepsOrTime(set)}×${set.weight}`)
                                  .join(" · ") || "brak serii"}
                              </p>
                              <p className="mt-0.5 text-[10px] tabular-nums text-muted-foreground">
                                {Math.round(v)} kg · max {top} kg · 1RM{" "}
                                {best1RM(ex.sets).toFixed(1)} kg
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openTrainingOnDate(s.date)}
                          className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-semibold text-foreground"
                        >
                          <ExternalLink className="h-3 w-3" /> Otwórz w Treningu
                        </button>
                        <button
                          type="button"
                          onClick={() => repeatSessionToday(s)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary/15 px-2.5 py-1.5 text-[11px] font-semibold text-primary"
                        >
                          <Repeat2 className="h-3 w-3" /> Powtórz na dziś
                        </button>
                        <button
                          type="button"
                          onClick={() => saveAsTemplate(s)}
                          className="rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-semibold text-foreground"
                        >
                          Zapisz szablon
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
            {sessionList.length === 0 ? (
              <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Brak sesji w wybranym zakresie.
              </li>
            ) : null}
          </ul>
        </section>
      )}

      <AppNav />
    </main>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-secondary px-2 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}
