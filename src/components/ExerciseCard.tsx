import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Lightbulb,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Minus,
  X,
} from "lucide-react";
import { ExerciseChart } from "@/components/ExerciseChart";
import { RestTimer } from "@/components/RestTimer";
import {
  loadRestEnabled,
  REST_ENABLED_CHANGED,
} from "@/lib/rest-settings";
import {
  loadTipsEnabled,
  TIPS_ENABLED_CHANGED,
} from "@/lib/tip-settings";
import { getCollapsedExerciseIds, setCollapsedExercise } from "@/lib/ui-prefs";
import { ATLAS_NAMES } from "@/lib/exercise-atlas";
import {
  best1RM,
  exerciseProfile,
  isAutoRepRange,
  formatRepsOrTime,
  formatTime,
  parseRepsOrTime,
  bestInWindow,
  computeProgress,
  exerciseHistory,
  nextSessionSuggestions,
  prFlags,
  shortDatePL,
  topWeight,
  totalReps,
  volume,
  workingSets,
  type Exercise,
  type Session,
} from "@/lib/workout-store";

type Props = {
  index: number;
  exercise: Exercise;
  date: string;
  sessions: Session[];
  onChange: (ex: Exercise) => void;
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
};


function pctLabel(v: number) {
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(1)}%`;
}

/** Jedna rameczka: ikona · etykieta · wartość · % progresu */
function MetricPill({
  label,
  value,
  pct,
}: {
  label: string;
  value: string;
  pct?: number | null;
}) {
  const hasPct = typeof pct === "number";
  const up = hasPct && pct > 0.05;
  const down = hasPct && pct < -0.05;
  const Icon = up ? TrendingUp : down ? TrendingDown : Minus;
  const iconTone = up ? "text-success" : down ? "text-danger" : "text-muted-foreground";
  return (
    <div className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1.5">
      <Icon className={`h-3.5 w-3.5 shrink-0 ${iconTone}`} />
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold tabular-nums text-muted-foreground">{value}</span>
      {hasPct ? (
        <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
          {pctLabel(pct)}
        </span>
      ) : null}
    </div>
  );
}

function isSetFilled(s: { reps: number; weight: number; timeSec?: number }) {
  return (s.timeSec ?? 0) > 0 || ((s.reps || 0) > 0 && (s.weight || 0) > 0);
}

export function ExerciseCard({
  index,
  exercise,
  date,
  sessions,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: Props) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [restSignal, setRestSignal] = useState<Record<number, number>>({});
  const [collapsed, setCollapsed] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [nameQuery, setNameQuery] = useState("");
  
  // Stan sprawdzający, czy timery przerw są włączone w localStorage (domyślnie true)
  const [restEnabled, setRestEnabled] = useState(true);
  const [tipsEnabled, setTipsEnabled] = useState(true);

  useEffect(() => {
    const syncRest = () => setRestEnabled(loadRestEnabled());
    const syncTips = () => setTipsEnabled(loadTipsEnabled());
    syncRest();
    syncTips();
    window.addEventListener(REST_ENABLED_CHANGED, syncRest);
    window.addEventListener(TIPS_ENABLED_CHANGED, syncTips);
    window.addEventListener("storage", syncRest);
    window.addEventListener("storage", syncTips);
    return () => {
      window.removeEventListener(REST_ENABLED_CHANGED, syncRest);
      window.removeEventListener(TIPS_ENABLED_CHANGED, syncTips);
      window.removeEventListener("storage", syncRest);
      window.removeEventListener("storage", syncTips);
    };
  }, []);

  useEffect(() => {
    setCollapsed(getCollapsedExerciseIds(date).has(exercise.id));
  }, [date, exercise.id]);

  const toggleCollapsed = (next: boolean) => {
    setCollapsed(next);
    setCollapsedExercise(date, exercise.id, next);
  };

  const bumpRest = (i: number, s: { reps: number; weight: number }) => {
    if (!s.reps || !s.weight) return;
    // Jeśli przerwa jest już zapisana przy tej serii — nie odpalaj kolejnego timera
    if (exercise.sets[i]?.restSec) return;
    setRestSignal((prev) => ({ ...prev, [i]: (prev[i] ?? 0) + 1 }));
  };

  const knownNames = useMemo(() => {
    const own = sessions.flatMap((s) => s.exercises.map((x) => x.name.trim())).filter(Boolean);
    return Array.from(new Set([...own, ...ATLAS_NAMES])).filter((n) => n !== exercise.name.trim());
  }, [sessions, exercise.name]);

  const nameSuggestions = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    if (!q) return knownNames.slice(0, 40);
    return knownNames.filter((n) => n.toLowerCase().includes(q)).slice(0, 40);
  }, [knownNames, nameQuery]);

  useEffect(() => {
    if (!nameOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (nameBoxRef.current && !nameBoxRef.current.contains(e.target as Node)) {
        setNameOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [nameOpen]);

  const nameBoxRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const progress = computeProgress(sessions, date, exercise);
  // Pełna historia do wykresu (z deloadami); do planu i "Ostatnio" i tak bierzemy normalne dni
  const history = useMemo(
    () => exerciseHistory(sessions, exercise.name, { includeAll: true }),
    [sessions, exercise.name],
  );
  const historyNormal = useMemo(
    () => exerciseHistory(sessions, exercise.name),
    [sessions, exercise.name],
  );
  const pr = prFlags(sessions, date, exercise);

  // Poprzednia NORMALNA sesja (bez deload/rest) – od niej liczymy plan
  const previousSession = useMemo(() => {
    const pastSessions = historyNormal.filter((h) => h.date < date);
    return pastSessions.length > 0 ? pastSessions[pastSessions.length - 1] : null;
  }, [historyNormal, date]);

  // Sugestie progresji – uwzględniają też serie już wpisane dziś
  const suggestions = useMemo(
    () => nextSessionSuggestions(sessions, date, exercise.name, undefined, exercise.sets),
    [sessions, date, exercise.name, exercise.sets],
  );

  const best30 = bestInWindow(sessions, date, exercise.name, 30);
  const best60 = bestInWindow(sessions, date, exercise.name, 60);
  const e1rm = best1RM(exercise.sets);
  const profile = exerciseProfile(exercise.name || "");
  const autoRange = `${profile.repRange[0]}–${profile.repRange[1]}`;
  // Z planu trenera zostaje ręczny zakres; automatyczny zawsze liczony z NAZWY ćwiczenia
  const rangeValue =
    (exercise.coachRange || "").trim() && !isAutoRepRange(exercise.coachRange)
      ? (exercise.coachRange || "").trim()
      : autoRange;
  const prevE1rm = history.filter((h) => h.date < date).slice(-1)[0]?.e1rm ?? 0;

  const allSetsDone = exercise.sets.length > 0 && exercise.sets.every(isSetFilled);
  const volKg = Math.round(volume(exercise.sets, exercise.name));

  const update = (patch: Partial<Exercise>) => onChange({ ...exercise, ...patch });

  type SetPatch = {
    [K in keyof Exercise["sets"][number]]?: Exercise["sets"][number][K] | undefined;
  };
  const updateSet = (i: number, patch: SetPatch) => {
    const sets = exercise.sets.map((s, si) => {
      if (si !== i) return s;
      const next = { ...s, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(patch)) {
        if ((patch as Record<string, unknown>)[k] === undefined) delete next[k];
      }
      return next as Exercise["sets"][number];
    });
    update({ sets });
  };

  const lastSets = history.filter((h) => h.date < date).slice(-1)[0]?.sets ?? [];
  const copyPicked = () => {
    const copied = picked
      .slice()
      .sort((a, b) => a - b)
      .map((i) => lastSets[i])
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((s) => ({ ...s }));
    if (copied.length === 0) return;
    update({ sets: [...exercise.sets, ...copied] });
    setPicked([]);
  };

  if (collapsed) {
    return (
      <article className="rounded-2xl border border-primary/30 bg-card/80 px-3 py-2.5 shadow-sm">
        <div className="flex w-full items-center gap-3">
          <button
            type="button"
            onClick={() => toggleCollapsed(false)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-sm font-bold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            title="Rozwiń ćwiczenie"
            aria-label="Rozwiń ćwiczenie"
          >
            {index + 1}
          </button>
          <button
            type="button"
            onClick={() => toggleCollapsed(false)}
            className="min-w-0 flex-1 text-left"
          >
            <p className="truncate text-sm font-semibold text-foreground">
              {exercise.name.trim() || "Bez nazwy"}
            </p>
            <p className="text-[11px] tabular-nums text-muted-foreground">
              {volKg.toLocaleString("pl-PL")} kg · {exercise.sets.length} serii
            </p>
          </button>
          {allSetsDone ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              <Check className="h-3 w-3" /> Ukończone
            </span>
          ) : (
            <span className="text-[10px] text-muted-foreground">zwinięte</span>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-lg shadow-black/20">
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => toggleCollapsed(true)}
          className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground transition-opacity hover:opacity-80"
          title="Zwiń ćwiczenie"
          aria-label="Zwiń ćwiczenie"
        >
          {index + 1}
        </button>

        <div ref={nameBoxRef} className="relative min-w-0 flex-1">
          <input
            ref={nameInputRef}
            value={nameOpen ? nameQuery : exercise.name}
            onChange={(e) => {
              const v = e.target.value;
              setNameQuery(v);
              update({ name: v, coachRange: isAutoRepRange(exercise.coachRange) ? undefined : exercise.coachRange });
              if (!nameOpen) setNameOpen(true);
            }}
            onFocus={() => {
              setNameQuery(exercise.name);
              setNameOpen(true);
              requestAnimationFrame(() => {
                nameInputRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
              });
            }}
            placeholder="Dodaj ćwiczenie…"
            maxLength={80}
            autoComplete="off"
            className="w-full rounded-lg bg-transparent px-1 py-1 text-base font-semibold text-foreground outline-none focus:bg-secondary"
          />

          {nameOpen && nameSuggestions.length > 0 ? (
            <ul className="absolute bottom-full left-0 right-0 z-50 mb-1 max-h-48 overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-lg">
              {nameSuggestions.map((n) => (
                <li key={n}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      update({ name: n, coachRange: isAutoRepRange(exercise.coachRange) ? undefined : exercise.coachRange });
                      setNameQuery(n);
                      setNameOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 text-left text-sm hover:bg-secondary ${
                      n === exercise.name
                        ? "bg-primary/15 font-medium text-primary"
                        : "text-foreground"
                    }`}
                  >
                    {n}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={onMoveUp}
            disabled={!canMoveUp}
            aria-label="Przesuń w górę"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-25"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            onClick={onMoveDown}
            disabled={!canMoveDown}
            aria-label="Przesuń w dół"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-25"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            onClick={onRemove}
            aria-label="Usuń ćwiczenie"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {pr.any ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
            <Trophy className="h-3 w-3" /> PR
          </span>
          {pr.weight ? <PrTag>ciężar</PrTag> : null}
          {pr.reps ? <PrTag>powtórzenia</PrTag> : null}
          {pr.volume ? <PrTag>objętość</PrTag> : null}
          {pr.e1rm ? <PrTag>1RM</PrTag> : null}
        </div>
      ) : null}

      <div className="mt-3 space-y-2">
        {exercise.sets.map((set, i) => (
          <div key={i} className="rounded-xl border border-transparent px-0 py-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  const next = exercise.sets.map((s, j) =>
                    j === i ? { ...s, warmup: !s.warmup } : s,
                  );
                  const moved = next[i];
                  if (!moved) return;
                  const without = next.filter((_, j) => j !== i);
                  if (moved.warmup) {
                    update({ sets: [moved, ...without] });
                  } else {
                    const warm = without.filter((s) => s.warmup);
                    const work = without.filter((s) => !s.warmup);
                    update({ sets: [...warm, moved, ...work] });
                  }
                }}
                title={set.warmup ? "Seria rozgrzewkowa" : "Seria robocza"}
                className={`w-8 shrink-0 rounded-md py-1 text-[10px] font-bold uppercase ${
                  set.warmup
                    ? "bg-secondary text-muted-foreground"
                    : "bg-primary/15 text-primary"
                }`}
              >
                {set.warmup ? "W-up" : `${i + 1}`}
              </button>
              <RepsInput
                set={set}
                onChange={(p) => updateSet(i, { reps: p.reps, timeSec: p.timeSec })}
                onDone={(p) => bumpRest(i, { reps: p.reps || p.timeSec || 0, weight: set.weight })}
              />
              <span className="text-sm text-muted-foreground">x</span>
              <WeightInput
                weight={set.weight}
                prevWeight={set.prevWeight}
                onCommit={(w) => updateSet(i, { weight: w })}
                onDone={(w) => bumpRest(i, { reps: set.reps, weight: w })}
              />
              {/* Timer wyświetla się tylko wtedy, gdy globalna opcja restEnabled jest włączona */}
              {restEnabled &&
              (!(exercise.coachRange || exercise.coachRest) ||
                exercise.coachRest ||
                set.restSec) ? (
                <RestTimer
                  compact
                  autoSignal={restSignal[i] ?? 0}
                  saved={typeof set.restSec === "number" && set.restSec > 0}
                  {...(set.restSec !== undefined ? { presetSec: set.restSec } : {})}
                  onSave={(secVal) => updateSet(i, { restSec: secVal })}
                  onClearSaved={() => updateSet(i, { restSec: undefined })}
                />
              ) : null}
              <button
                onClick={() => update({ sets: exercise.sets.filter((_, si) => si !== i) })}
                aria-label="Usuń serię"
                className="ml-auto rounded-md p-1 text-muted-foreground hover:text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              value={set.note ?? ""}
              onChange={(e) => updateSet(i, { note: e.target.value })}
              placeholder="notatka (np. dropset)"
              maxLength={60}
              className="mt-1 w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-muted-foreground outline-none focus:border-input focus:bg-secondary"
            />
          </div>
        ))}

        {/* 1. UWAGI TRENERA – NAD PRZYCISKAMI, W OSOBNYM BLOKU */}
        {exercise.coachNote ? (
          <div className="mt-3">
            <p className="rounded-xl border border-border/60 bg-secondary/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">Uwagi: </span>
              {exercise.coachNote}
            </p>
          </div>
        ) : null}

        {/* 2. PRZYCISKI DODAWANIA SERII I ZAKRESÓW – W OSOBNYM WIERSZU PONIŻEJ */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => update({ sets: [...exercise.sets, { reps: 0, weight: 0 }] })}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-primary hover:bg-secondary"
          >
            <Plus className="h-3.5 w-3.5" /> Dodaj serię
          </button>
          <button
            type="button"
            onClick={() =>
              update({
                sets: [{ reps: 0, weight: 0, warmup: true }, ...exercise.sets],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary"
          >
            <Plus className="h-3.5 w-3.5" /> Rozgrzewkowa
          </button>
          {exercise.coachRest ? (
            <span
              className="inline-flex items-center rounded-lg border border-border bg-secondary px-2.5 py-1.5 text-xs tabular-nums text-muted-foreground"
              title="Przerwa z planu (tylko podgląd)"
            >
              Przerwa: {exercise.coachRest}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-3 space-y-2 rounded-2xl border border-border bg-secondary/40 p-3">
        {progress ? (
          <>
            <p className="text-[11px] font-medium text-muted-foreground">
              Progres serii względem {shortDatePL(progress.prevDate)}
            </p>
            <div className="flex flex-col gap-1.5">
              <MetricPill
                label="Powtórzenia"
                value={String(totalReps(exercise.sets))}
                pct={progress.repsPct}
              />
              <MetricPill
                label="Objętość"
                value={`${volume(exercise.sets, exercise.name).toFixed(0)} kg`}
                pct={progress.volumePct}
              />
              <MetricPill
                label="Estym. 1RM"
                value={`${e1rm.toFixed(1)} kg`}
                pct={progress.e1rmPct}
              />
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1">
                <span className="text-[11px] text-muted-foreground">Zakres</span>
                <input
                  value={rangeValue}
                  onChange={(e) => update({ coachRange: e.target.value })}
                  className="w-14 rounded-md border border-border bg-secondary px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-primary outline-none focus:border-primary"
                  placeholder={autoRange}
                  maxLength={12}
                  aria-label="Zakres powtórzeń"
                  title={`Zakres dla „${profile.kind}”: ${autoRange}${
                    (exercise.coachRange || "").trim() && !isAutoRepRange(exercise.coachRange)
                      ? " (z planu / własny)"
                      : " (auto)"
                  }`}
                />
              </span>
            </div>
          </>
        ) : (
          <>
            <p className="text-[11px] text-muted-foreground">
              {previousSession
                ? `Wpisz serie, żeby zobaczyć progres względem ${shortDatePL(previousSession.date)}`
                : "Pierwszy zapis tego ćwiczenia – progres pojawi się następnym razem"}
            </p>
            <div className="flex flex-col gap-1.5">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1 text-[11px] tabular-nums">
                <span className="text-muted-foreground">Objętość</span>
                <span className="font-semibold text-foreground">
                  {volume(exercise.sets, exercise.name).toFixed(1)} kg
                </span>
              </span>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1 text-[11px] tabular-nums">
                <span className="text-muted-foreground">Powtórzenia</span>
                <span className="font-semibold text-foreground">{totalReps(exercise.sets)}</span>
              </span>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1 text-[11px] tabular-nums">
                <span className="text-muted-foreground">Estym. 1RM</span>
                <span className="font-semibold text-foreground">{e1rm.toFixed(1)} kg</span>
                {prevE1rm > 0 ? (
                  <span className={e1rm >= prevE1rm ? "text-success" : "text-danger"}>
                    ({e1rm >= prevE1rm ? "+" : ""}
                    {(e1rm - prevE1rm).toFixed(1)} kg)
                  </span>
                ) : null}
              </span>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border/80 bg-secondary px-2.5 py-1">
                <span className="text-[11px] text-muted-foreground">Zakres</span>
                <input
                  value={rangeValue}
                  onChange={(e) => update({ coachRange: e.target.value })}
                  className="w-14 rounded-md border border-border bg-secondary px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums text-primary outline-none focus:border-primary"
                  placeholder={autoRange}
                  maxLength={12}
                  aria-label="Zakres powtórzeń"
                  title={`Zakres dla „${profile.kind}”: ${autoRange}${
                    (exercise.coachRange || "").trim() && !isAutoRepRange(exercise.coachRange)
                      ? " (z planu / własny)"
                      : " (auto)"
                  }`}
                />
              </span>
            </div>
          </>
        )}
      </div>

      {/* SEKCJA: NA DZISIEJSZY TRENING — można wyłączyć w Narzędziach */}
      {tipsEnabled && exercise.name.trim() ? (
        <div className="mt-3 space-y-1.5 rounded-xl border border-border bg-secondary/50 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
            <Lightbulb className="h-3.5 w-3.5" /> Na dzisiejszy trening
          </p>
          {!previousSession ? (
            <p className="text-xs leading-snug text-foreground">
              To Twoje pierwsze podejście do tego ćwiczenia. Zapisz serie, a następnym razem dostaniesz konkretną podpowiedź progresji.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs leading-snug text-foreground">
              <p className="text-muted-foreground">
                Ostatnio ({shortDatePL(previousSession.date)}):{" "}
                {workingSets(previousSession.sets)
                  .map((s, idx) => `${idx + 1}) ${formatRepsOrTime(s)}×${s.weight} kg`)
                  .join(" · ")}
              </p>
              {suggestions.length > 0 ? (
                <ul className="space-y-1">
                  {suggestions.map((s, i) => (
                    <li
                      key={i}
                      className={
                        i === 0
                          ? "font-semibold text-primary"
                          : s.tone === "warn"
                            ? "text-amber-400/90"
                            : "text-muted-foreground"
                      }
                    >
                      {i === 0 ? "→ " : "• "}
                      {s.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Brak danych do wygenerowania planu.</p>
              )}
            </div>
          )}
        </div>
      ) : null}

      <button
        onClick={() => setOpen((o) => !o)}
        className="mt-3 flex w-full items-center justify-between rounded-lg px-1 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        Wykres, historia i kopiowanie serii
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div className="mt-2 space-y-3 rounded-xl border border-border p-3">
          {best30.date || best60.date ? (
            <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
              <BestBox
                title="Najlepsze 30 dni"
                best={best30}
                cur={{ v: volume(exercise.sets, exercise.name), e: e1rm }}
              />
              <BestBox
                title="Najlepsze 60 dni"
                best={best60}
                cur={{ v: volume(exercise.sets, exercise.name), e: e1rm }}
              />
            </div>
          ) : null}
          <ExerciseChart history={history} />
          {lastSets.length > 0 ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Skopiuj wybrane serie z ostatniego razu
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {lastSets.map((s, i) => (
                  <button
                    key={i}
                    onClick={() =>
                      setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] tabular-nums ${
                      picked.includes(i)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {formatRepsOrTime(s)}×{s.weight}kg
                  </button>
                ))}
                <button
                  onClick={copyPicked}
                  disabled={picked.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-primary disabled:opacity-40"
                >
                  <Copy className="h-3 w-3" /> Kopiuj ({picked.length})
                </button>
              </div>
            </div>
          ) : null}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Ostatnie treningi
            </p>
            <ul className="mt-1 space-y-1">
              {history
                .slice(-5)
                .reverse()
                .map((h) => (
                  <li
                    key={h.date}
                    className="flex justify-between text-[11px] tabular-nums text-muted-foreground"
                  >
                    <span>{shortDatePL(h.date)}</span>
                    <span>
                      {workingSets(h.sets).length}×, {Math.round(h.volume)} kg obj., max {h.top} kg
                    </span>
                  </li>
                ))}
            </ul>
            {exercise.name.trim() ? (
              <Link
                to="/historia"
                search={{ ex: exercise.name.trim() }}
                className="mt-2 inline-block text-[11px] font-medium text-primary"
              >
                Pełna historia ćwiczenia →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function PrTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-success">{children}</span>
  );
}

function BestBox({
  title,
  best,
  cur,
}: {
  title: string;
  best: { volume: number; weight: number; e1rm: number; date: string | null };
  cur: { v: number; e: number };
}) {
  if (!best.date) return <div />;
  const diff = best.volume > 0 ? ((cur.v - best.volume) / best.volume) * 100 : 0;
  return (
    <div className="rounded-lg border border-border p-2">
      <p className="text-[10px] uppercase tracking-wide">{title}</p>
      <p className="tabular-nums text-foreground">
        {Math.round(best.volume)} kg obj. · {best.weight} kg · 1RM {best.e1rm.toFixed(1)}
      </p>
      <p className={diff >= 0 ? "text-success" : "text-danger"}>
        dziś {diff >= 0 ? "+" : ""}
        {diff.toFixed(1)}% obj. vs best
      </p>
    </div>
  );
}


function WeightInput({
  weight,
  prevWeight,
  onCommit,
  onDone,
}: {
  weight: number;
  prevWeight?: number;
  onCommit: (w: number) => void;
  onDone: (w: number) => void;
}) {
  const display = weight ? String(weight) : "";
  const [draft, setDraft] = useState(display);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(weight ? String(weight) : "");
  }, [weight, focused]);

  const commit = (raw: string) => {
    const v = raw.trim().replace(",", ".");
    if (v === "" || v === ".") {
      onCommit(0);
      return 0;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) {
      onCommit(weight || 0);
      return weight || 0;
    }
    onCommit(n);
    return n;
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value.replace(",", ".");
        // pozwól pisać: 6, 60, 60.5, .
        if (raw !== "" && !/^\d*\.?\d*$/.test(raw)) return;
        setDraft(raw);
        // aktualizuj rodzica tylko przy sensownej liczbie (nie w trakcie „60.” → utrata kropki)
        if (raw === "" ) {
          onCommit(0);
        } else if (/^\d+(\.\d+)?$/.test(raw)) {
          onCommit(Number(raw));
        }
      }}
      onBlur={() => {
        setFocused(false);
        const n = commit(draft);
        setDraft(n ? String(n) : "");
        onDone(n);
      }}
      placeholder={prevWeight ? String(prevWeight) : "—"}
      title={prevWeight ? `Ostatnio: ${prevWeight} kg` : undefined}
      className={`w-16 rounded-lg border bg-secondary px-2 py-2 text-center text-sm tabular-nums outline-none focus:border-primary ${
        prevWeight && !weight
          ? "border-primary/60 placeholder:font-semibold placeholder:text-primary"
          : "border-input"
      }`}
    />
  );
}

function RepsInput({
  set,
  onChange,
  onDone,
}: {
  set: Exercise["sets"][number];
  onChange: (p: { reps: number; timeSec?: number }) => void;
  onDone: (p: { reps: number; timeSec?: number }) => void;
}) {
  const display = set.timeSec ? formatTime(set.timeSec) : set.reps ? String(set.reps) : "";
  const [draft, setDraft] = useState(display);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    // Nie nadpisuj tego, co użytkownik właśnie pisze (sync / re-render)
    if (!focused) setDraft(display);
  }, [display, focused]);
  const prev = set.prevTimeSec
    ? formatTime(set.prevTimeSec)
    : set.prevReps
      ? String(set.prevReps)
      : "";
  const empty = !set.reps && !set.timeSec;
  return (
    <input
      type="text"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseRepsOrTime(e.target.value));
      }}
      onBlur={(e) => {
        setFocused(false);
        const p = parseRepsOrTime(e.target.value);
        setDraft(p.timeSec ? formatTime(p.timeSec) : p.reps ? String(p.reps) : "");
        onDone(p);
      }}
      placeholder={prev || "—"}
      title="Powtórzenia lub czas (np. 12, 40s, 1:20, 1min 20s)"
      aria-label="Powtórzenia / Czas"
      className={`w-16 rounded-lg border bg-secondary px-2 py-2 text-center text-sm tabular-nums text-foreground outline-none focus:border-primary ${
        prev && empty
          ? "border-primary/60 placeholder:font-semibold placeholder:text-primary"
          : "border-input"
      }`}
    />
  );
}
