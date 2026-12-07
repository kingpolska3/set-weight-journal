import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Stethoscope,
} from "lucide-react";
import { toast } from "sonner";
import { AppNav } from "@/components/AppNav";
import { useAuth } from "@/hooks/useAuth";
import {
  POSTURE_DEFECTS,
  correctiveToPlanExercise,
  type CorrectiveExercise,
  type PostureDefect,
} from "@/lib/posture-defects";
import { fetchPlans, savePlanData, type PlanRow } from "@/lib/trainer-plans";

export const Route = createFileRoute("/wady-postawy")({
  head: () => ({
    meta: [
      { title: "Wady postawy — testy i ćwiczenia korekcyjne" },
      {
        name: "description",
        content:
          "Katalog wad postawy dla trenera: testy diagnostyczne i ćwiczenia korekcyjne do planu podopiecznego.",
      },
    ],
  }),
  component: WadyPostawyPage,
});

type ApplyState = {
  defect: PostureDefect;
  selected: Set<string>;
};

function WadyPostawyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(POSTURE_DEFECTS[0]?.id ?? null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [apply, setApply] = useState<ApplyState | null>(null);
  const [planId, setPlanId] = useState("");
  const [dayId, setDayId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void fetchPlans(user.id)
      .then((list) => {
        if (!cancelled) setPlans(list);
      })
      .catch(() => {
        if (!cancelled) toast.error("Nie udało się wczytać podopiecznych");
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === planId) ?? null,
    [plans, planId],
  );
  const days = selectedPlan?.data.days ?? [];

  const openApply = (defect: PostureDefect) => {
    setApply({
      defect,
      selected: new Set(defect.exercises.map((e) => e.id)),
    });
    setPlanId(plans[0]?.id ?? "");
    setDayId("");
  };

  const toggleEx = (id: string) => {
    if (!apply) return;
    const next = new Set(apply.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setApply({ ...apply, selected: next });
  };

  const confirmApply = async () => {
    if (!apply || !user) {
      toast.error("Zaloguj się jako trener");
      return;
    }
    if (!planId || !dayId) {
      toast.error("Wybierz podopiecznego i dzień treningowy");
      return;
    }
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    const picked = apply.defect.exercises.filter((e) => apply.selected.has(e.id));
    if (!picked.length) {
      toast.error("Zaznacz co najmniej jedno ćwiczenie");
      return;
    }

    const newExercises = picked.map(correctiveToPlanExercise);
    const daysNext = (plan.data.days ?? []).map((d) =>
      d.id === dayId
        ? {
            ...d,
            exercises: [
              ...d.exercises,
              ...newExercises.map((ex) => ({
                ...ex,
                note: `${ex.note || ""} · po sesji głównej`.trim(),
                coachNote:
                  `${ex.coachNote || ""} Wykonać po głównej części treningu.`.trim(),
              })),
            ],
          }
        : d,
    );

    setSaving(true);
    try {
      const nextData = { ...plan.data, days: daysNext };
      await savePlanData(planId, nextData);
      toast.success(
        `Dodano ${picked.length} ćw. korekcyjne → ${plan.data.name} · ${
          daysNext.find((d) => d.id === dayId)?.name || "dzień"
        }`,
      );
      setApply(null);
    } catch (e) {
      console.error(e);
      toast.error("Nie udało się zapisać w planie");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background pb-24 text-foreground">
      <header className="border-b border-border bg-card/80 px-4 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <Link
            to="/trener"
            search={{ tab: "podopieczni" }}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Panel trenera
          </Link>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-primary">
            Diagnostyka i korekcja
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Wady postawy</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Testy, wskazówki i ćwiczenia korekcyjne — możesz dodać je do dnia planu
            podopiecznego (po sesji głównej).
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-4 py-5">
        {POSTURE_DEFECTS.map((d) => {
          const open = openId === d.id;
          return (
            <article
              key={d.id}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <button
                type="button"
                onClick={() => setOpenId(open ? null : d.id)}
                className="flex w-full items-start gap-3 p-4 text-left"
                aria-expanded={open}
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Stethoscope className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    {d.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {d.aliases.join(" · ")}
                  </span>
                </span>
                {open ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}
              </button>

              {open ? (
                <div className="space-y-4 border-t border-border px-4 pb-4 pt-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Charakterystyka
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-foreground">
                      {d.characteristics}
                    </p>
                  </div>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Proste testy
                    </p>
                    <ul className="mt-2 space-y-2">
                      {d.tests.map((t) => (
                        <li
                          key={t.name}
                          className="rounded-xl border border-border/70 bg-secondary/40 px-3 py-2"
                        >
                          <p className="text-xs font-semibold text-primary">{t.name}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                            {t.how}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Ćwiczenia korekcyjne
                    </p>
                    <ul className="mt-2 space-y-2">
                      {d.exercises.map((ex) => (
                        <li
                          key={ex.id}
                          className="rounded-xl border border-border/70 px-3 py-2"
                        >
                          <p className="text-sm font-medium text-foreground">{ex.name}</p>
                          <p className="mt-0.5 text-xs text-primary">{ex.prescription}</p>
                          {ex.note ? (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {ex.note}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {d.caution ? (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200/90">
                      {d.caution}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => openApply(d)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
                  >
                    <Check className="h-4 w-4" /> Zastosuj u podopiecznego
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}

        <p className="px-1 text-[11px] text-muted-foreground">
          Materiał edukacyjny dla trenera. Nie zastępuje diagnozy medycznej ani fizjoterapii.
        </p>
      </main>

      {apply ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={() => !saving && setApply(null)}
        >
          <div
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Zastosuj korekcję
            </p>
            <h2 className="mt-1 text-lg font-bold text-foreground">{apply.defect.title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Wybierz ćwiczenia, podopiecznego i dzień — trafią na koniec dnia planu (po sesji).
            </p>

            <p className="mt-4 text-[10px] font-semibold uppercase text-muted-foreground">
              Ćwiczenia
            </p>
            <ul className="mt-1 space-y-1.5">
              {apply.defect.exercises.map((ex: CorrectiveExercise) => {
                const on = apply.selected.has(ex.id);
                return (
                  <li key={ex.id}>
                    <button
                      type="button"
                      onClick={() => toggleEx(ex.id)}
                      className={`flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs ${
                        on
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border"
                        }`}
                      >
                        {on ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <span>
                        <span className="font-medium">{ex.name}</span>
                        <span className="mt-0.5 block text-[11px] opacity-80">
                          {ex.prescription}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <label className="mt-4 block">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                Podopieczny
              </span>
              <select
                value={planId}
                onChange={(e) => {
                  setPlanId(e.target.value);
                  setDayId("");
                }}
                className="mt-1 w-full rounded-xl border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary"
              >
                <option value="">— wybierz —</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.data.name || "Bez nazwy"}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                Dzień treningowy (po sesji)
              </span>
              <select
                value={dayId}
                onChange={(e) => setDayId(e.target.value)}
                disabled={!planId}
                className="mt-1 w-full rounded-xl border border-input bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-50"
              >
                <option value="">— wybierz dzień —</option>
                {days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {(d.weekday ? `${d.weekday} · ` : "") + (d.name || "Dzień")} (
                    {d.exercises.length} ćw.)
                  </option>
                ))}
              </select>
            </label>

            {!plans.length ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Brak podopiecznych. Najpierw dodaj plan w{" "}
                <button
                  type="button"
                  className="text-primary underline"
                  onClick={() =>
                    void navigate({ to: "/plany", search: { from: "trener" } })
                  }
                >
                  tworzeniu planów
                </button>
                .
              </p>
            ) : null}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setApply(null)}
                className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium text-muted-foreground"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmApply()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                <ClipboardList className="h-4 w-4" />
                {saving ? "Zapisywanie…" : "Dodaj do planu"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <AppNav />
    </div>
  );
}
