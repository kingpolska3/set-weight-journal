import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  ClipboardList,
  Copy,
  Eye,
  Flame,
  Pencil,
  Plus,
  Share2,
  Upload,
  Timer,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppNav } from "@/components/AppNav";
import { ClientIntake } from "@/components/ClientIntake";
import { ExerciseAtlas } from "@/components/ExerciseAtlas";
import { useAuth } from "@/hooks/useAuth";
import { useTrainerAccess } from "@/hooks/useTrainerAccess";
import { Button } from "@/components/ui/button";
import { getCollapsedPlanDays, setCollapsedPlanDay } from "@/lib/ui-prefs";
import { flushSync, touchUiPrefsLocal } from "@/lib/cloud-sync";
import { ATLAS_NAMES } from "@/lib/exercise-atlas";
import {
  formatRepsOrTime,
  parseRepsOrTime,
  uid,
  volume,
  workingSets,
} from "@/lib/workout-store";
import {
  loadClientSessions,
  removeClientSessionWithCloud,
  syncClientSessionsFromCloud,
  type ClientSession,
} from "@/lib/client-sessions";
import {
  LOCAL_KEY,
  claimLink,
  createPlan,
  deletePlan,
  fetchPlans,
  syncTrainerPlansFromCloud,
  leavePlan,
  listShares,
  removeShare,
  savePlanData,
  publishPlanUpdate,
  setLinkAccess,
  sharePlan,
  type Client,
  type LinkAccess,
  type PlanDay,
  type PlanExercise,
  type PlanRow,
  type PlanSet,
  type ShareEntry,
} from "@/lib/trainer-plans";
import { clientToReceivedPlan, upsertReceivedPlan } from "@/lib/received-plans";

export const Route = createFileRoute("/plany")({
  validateSearch: (s: Record<string, unknown>): { plan?: string; planId?: string; from?: string } => ({
    plan: typeof s["plan"] === "string" ? s["plan"] : undefined,
    planId: typeof s["planId"] === "string" ? s["planId"] : undefined,
    from: typeof s["from"] === "string" ? s["from"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Tworzenie planów treningowych dla podopiecznych" },
      {
        name: "description",
        content: "Dziennik trenera: twórz i udostępniaj plany treningowe podopiecznym.",
      },
      { property: "og:title", content: "Tworzenie planów treningowych dla podopiecznych" },
      {
        property: "og:description",
        content: "Twórz plany treningowe, oznaczaj serie rozgrzewkowe i udostępniaj je innym.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlansPage,
});

function setTonnage(s: PlanSet) {
  if (s.warmup) return 0;
  const p = parseRepsOrTime(s.reps);
  const w = Number(s.weight.replace(",", ".")) || 0;
  return p.timeSec ? 0 : p.reps * w;
}

function PlansPage() {
  const { user, loading } = useAuth();
  const { isTrainer, checking } = useTrainerAccess(user?.id);
  const { plan: linkToken, planId: openPlanId, from } = Route.useSearch();
  const navigate = useNavigate();

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [ready, setReady] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (loading || checking || !user) { setPlans([]); setReady(false); return; }
    let cancelled = false;
    (async () => {
      let local: Client[] = [];
      try {
        local = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
      } catch {
        /* ignore */
      }
      if (!user) {
        setPlans(
          local.map((c) => ({
            id: c.id,
            owner_id: "",
            data: c,
            link_token: "",
            link_access: "none",
            access: "local",
          })),
        );
        setReady(true);
        return;
      }
      try {
        if (isTrainer && local.length) {
          for (const c of local) await createPlan(user.id, c);
          localStorage.removeItem(LOCAL_KEY);
        }
        let claimed: string | null = null;
        if (linkToken) {
          claimed = await claimLink(linkToken);
          if (!claimed) {
            toast.error("Link do planu jest nieaktywny");
          } else {
            try {
              const rowsAfter = await fetchPlans(user.id);
              const claimedRow = rowsAfter.find((r) => r.id === claimed);
              if (claimedRow) {
                upsertReceivedPlan(
                  clientToReceivedPlan(claimedRow.id, claimedRow.data, {
                    token: linkToken,
                    sourceLabel: "Link udostępnienia",
                  }),
                );
                toast.success("Plan zapisany w Narzędziach → Otrzymane plany");
                void navigate({ to: "/narzedzia", search: {}, replace: true });
                if (cancelled) return;
                setPlans(rowsAfter);
                setReady(true);
                return;
              }
            } catch (e) {
              console.error(e);
            }
          }
          void navigate({ to: "/plany", search: {}, replace: true });
        }
        const rows = await syncTrainerPlansFromCloud(user.id);
        if (cancelled) return;
        setPlans(rows);
        if (claimed) setActiveId(claimed);
        else if (openPlanId && rows.some((r) => r.id === openPlanId)) {
          setActiveId(openPlanId);
        }
      } catch (e) {
        toast.error("Nie udało się wczytać planów");
        console.error(e);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, loading, checking, isTrainer, linkToken, openPlanId, navigate]);

  if (loading || checking || !user || (!isTrainer && !plans.length)) {
    return (
      <main className="min-h-screen bg-background pb-24">
        <header className="border-b border-border px-4 pb-5 pt-8">
          <div className="mx-auto max-w-2xl">
            <Link
              to={from === "trener" ? "/trener" : "/narzedzia"}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />{" "}
              {from === "trener" ? "Panel trenera" : "Narzędzia"}
            </Link>
            <div className="mt-2 flex items-center gap-2 text-primary">
              <ClipboardList className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em]">Strefa Trenera</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-foreground">Autoryzacja dostępu</h1>
          </div>
        </header>

        <section className="mx-auto max-w-md px-4 py-12">
          <div className="space-y-4 text-center">
            <h2 className="font-semibold">{loading || checking || (user && !ready) ? "Sprawdzanie dostępu…" : user ? "Brak uprawnień trenera" : "Zaloguj się na konto trenera"}</h2>
            {!user && !loading ? <Button asChild><Link to="/profil">Przejdź do Profilu</Link></Button> : null}
          </div>
        </section>
        <AppNav />
      </main>
    );
  }

  const active = plans.find((p) => p.id === activeId) ?? null;
  const own = plans.filter((p) => p.access === "owner" || p.access === "local");
  const shared = plans.filter((p) => p.access === "edit" || p.access === "view");

  const patchPlan = (row: PlanRow, data: Client) => {
    setPlans((l) => l.map((x) => (x.id === row.id ? { ...x, data } : x)));
    if (row.access === "local") return;
    clearTimeout(timers.current[row.id]);
    timers.current[row.id] = setTimeout(() => {
      savePlanData(row.id, data).catch(() => toast.error("Nie zapisano zmian w planie"));
    }, 400);
  };

  const flushPlan = async (row: PlanRow, data: Client) => {
    setPlans((l) => l.map((x) => (x.id === row.id ? { ...x, data } : x)));
    clearTimeout(timers.current[row.id]);
    if (row.access === "local") {
      try {
        const local = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]") as Client[];
        const next = local.some((c) => c.id === data.id)
          ? local.map((c) => (c.id === data.id ? data : c))
          : [...local, data];
        localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
      return;
    }
    await savePlanData(row.id, data);
  };

  const stashStartSnapshot = (planId: string, data: Client, dayId?: string) => {
    try {
      sessionStorage.setItem(
        "trainer-start-snapshot-v1",
        JSON.stringify({ planId, dayId: dayId ?? null, data, ts: Date.now() }),
      );
    } catch { /* ignore */ }
  };

  const addClient = async () => {
    if (!user || !isTrainer) return;
    const name = newName.trim();
    if (!name) return;
    const data: Client = { id: uid(), name, goal: "", days: [] };
    setNewName("");
    if (!user) {
      setPlans((l) => [
        ...l,
        {
          id: data.id,
          owner_id: "",
          data,
          link_token: "",
          link_access: "none",
          access: "local",
        },
      ]);
      setActiveId(data.id);
      return;
    }
    try {
      const row = await createPlan(user.id, data);
      setPlans((l) => [...l, row]);
      setActiveId(row.id);
    } catch {
      toast.error("Nie udało się dodać podopiecznego");
    }
  };

  const removeActive = async () => {
    if (!active) return;
    const mine = active.access === "owner" || active.access === "local";
    if (
      !confirm(
        mine
          ? `Usunąć plan „${active.data.name}”?`
          : `Usunąć udostępniony plan „${active.data.name}” ze swojej biblioteki?`,
      )
    )
      return;
    try {
      if (active.access === "owner") await deletePlan(active.id);
      else if (user && active.access !== "local") await leavePlan(active.id, user.id);
      setPlans((l) => l.filter((x) => x.id !== active.id));
      setActiveId(null);
    } catch {
      toast.error("Nie udało się usunąć");
    }
  };

  const chip = (p: PlanRow) => (
    <button
      key={p.id}
      onClick={() => setActiveId(p.id)}
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${
        p.id === activeId
          ? "bg-primary text-primary-foreground"
          : "bg-secondary text-muted-foreground"
      }`}
    >
      {p.access === "view" ? (
        <Eye className="h-3 w-3" />
      ) : p.access === "edit" ? (
        <Pencil className="h-3 w-3" />
      ) : null}
      {p.data.name || "Bez nazwy"}
    </button>
  );

  return (
    <main className="min-h-screen bg-background pb-24">
      <datalist id="plan-ex-names">
        {ATLAS_NAMES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <header className="border-b border-border px-4 pb-5 pt-8">
        <div className="mx-auto max-w-2xl flex items-center justify-between">
          <div>
            <Link
              to={from === "trener" ? "/trener" : "/narzedzia"}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />{" "}
              {from === "trener" ? "Panel trenera" : "Narzędzia"}
            </Link>
            <div className="mt-2 flex items-center gap-2 text-primary">
              <ClipboardList className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em]">Dziennik trenera</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-foreground">Tworzenie planów treningowych</h1>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              try {
                sessionStorage.removeItem("trainer-workspace-open-v1");
                localStorage.removeItem("trainer-auth-unlocked-v1");
              } catch { /* ignore */ }
              toast.message("Wylogowano z dziennika trenera");
              void navigate({ to: "/narzedzia" });
            }}
          >
            Wyloguj z konta trenerskiego
          </Button>
        </div>
      </header>
      <section className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        {!loading && !user ? (
          <p className="rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
            Plany zapisują się na tym urządzeniu.{" "}
            <Link to="/profil" className="font-medium text-primary">
              Zaloguj się w Profilu
            </Link>
            , aby je synchronizować i udostępniać.
          </p>
        ) : null}
        {isTrainer ? <div className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void addClient()}
            placeholder="Imię podopiecznego…"
            maxLength={60}
            className="min-w-0 flex-1 rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            onClick={() => void addClient()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            <UserPlus className="h-4 w-4" /> Dodaj
          </button>
        </div> : null}
        {ready && plans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Brak podopiecznych. Dodaj pierwszą osobę, aby zacząć tworzyć jej plan.
          </div>
        ) : null}
        {own.length ? (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Moje plany
            </p>
            <div className="flex flex-wrap gap-1.5">{own.map(chip)}</div>
          </div>
        ) : null}
        {shared.length ? (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Udostępnione mi
            </p>
            <div className="flex flex-wrap gap-1.5">{shared.map(chip)}</div>
          </div>
        ) : null}
        {active ? (
          <ClientEditor
            key={active.id}
            row={active}
            onChange={(d) => patchPlan(active, d)}
            onRemove={() => void removeActive()}
            onShare={() => setShareOpen(true)}
            onStartDay={async (dayId, data) => {
              try { await flushPlan(active, data); }
              catch { toast.error("Nie zapisano planu przed startem treningu"); return; }
              stashStartSnapshot(active.id, data, dayId);
              void navigate({
                to: "/trening-podopieczny",
                search: { plan: active.id, day: dayId },
              });
            }}
            onStartFree={async (data) => {
              try { await flushPlan(active, data); }
              catch { toast.error("Nie zapisano planu przed startem treningu"); return; }
              stashStartSnapshot(active.id, data);
              void navigate({
                to: "/trening-podopieczny",
                search: { plan: active.id },
              });
            }}
            onPublishUpdate={async (data) => {
              if (!user) {
                toast.info("Zaloguj się, aby wysłać uaktualnienie podopiecznym");
                return;
              }
              try {
                await flushPlan(active, data);
                await publishPlanUpdate(active.id, data);
                toast.success("Wysłano uaktualnienie planu do podopiecznych");
              } catch (e) {
                const msg = e instanceof Error ? e.message : "";
                if (msg.includes("published_data")) {
                  toast.error("Uruchom migrację SQL (published_data) – plan zapisany lokalnie w chmurze");
                } else {
                  toast.error("Nie udało się wysłać uaktualnienia");
                }
              }
            }}
          />
        ) : null}
        <ExerciseAtlas />
      </section>
      {shareOpen && active && active.access === "owner" ? (
        <ShareDialog
          row={active}
          onClose={() => setShareOpen(false)}
          onLinkAccess={(a) =>
            setPlans((l) => l.map((x) => (x.id === active.id ? { ...x, link_access: a } : x)))
          }
        />
      ) : null}
      <AppNav />
    </main>
  );
}

function ShareDialog({
  row,
  onClose,
  onLinkAccess,
}: {
  row: PlanRow;
  onClose: () => void;
  onLinkAccess: (a: LinkAccess) => void;
}) {
  const [ident, setIdent] = useState("");
  const [canEdit, setCanEdit] = useState(false);
  const [shares, setShares] = useState<ShareEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const url =
    typeof window !== "undefined" ? `${window.location.origin}/plany?plan=${row.link_token}` : "";
  const reload = () => listShares(row.id).then(setShares).catch(() => {});
  useEffect(() => {
    void reload();
  }, [row.id]);

  const changeLink = async (a: LinkAccess) => {
    try {
      await setLinkAccess(row.id, a);
      onLinkAccess(a);
    } catch {
      toast.error("Nie udało się zmienić ustawień linku");
    }
  };
  const copy = async () => {
    if (row.link_access === "none") await changeLink("view");
    await navigator.clipboard.writeText(url).catch(() => {});
    toast.success("Skopiowano link do planu");
  };
  const send = async () => {
    if (!ident.trim()) return;
    setBusy(true);
    try {
      const r = await sharePlan(row.id, ident, canEdit);
      if (r === "ok") {
        toast.success("Plan udostępniony");
        setIdent("");
        void reload();
      } else if (r === "self") toast.error("To Twoje konto");
      else toast.error("Nie znaleziono użytkownika o tej nazwie lub e-mailu");
    } catch {
      toast.error("Nie udało się udostępnić planu");
    }
    setBusy(false);
  };
  const toggle = async (s: ShareEntry) => {
    const name = s.username ?? s.display_name ?? "";
    if (!name) return;
    await sharePlan(row.id, name, !s.can_edit).catch(() =>
      toast.error("Nie udało się zmienić uprawnień"),
    );
    void reload();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-t-2xl border border-border bg-card p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold text-foreground">
            <Share2 className="h-4 w-4 text-primary" /> Udostępnij plan „{row.data.name}”
          </h2>
          <button onClick={onClose} aria-label="Zamknij" className="text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Link do planu
          </p>
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            {(["none", "view", "edit"] as const).map((a) => (
              <button
                key={a}
                onClick={() => void changeLink(a)}
                className={`rounded-lg py-1.5 ${
                  row.link_access === a
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                {a === "none" ? "Wyłączony" : a === "view" ? "Podgląd" : "Edycja"}
              </button>
            ))}
          </div>
          <button
            onClick={() => void copy()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-primary"
          >
            <Copy className="h-4 w-4" /> Kopiuj link
          </button>
          <p className="text-[11px] text-muted-foreground">
            Osoba otwierająca link musi być zalogowana – plan trafi do jej biblioteki.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Udostępnij osobie
          </p>
          <input
            value={ident}
            onChange={(e) => setIdent(e.target.value)}
            placeholder="nazwa użytkownika lub e-mail"
            className="w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <div className="flex gap-2">
            <div className="grid flex-1 grid-cols-2 gap-1.5 text-xs">
              <button
                onClick={() => setCanEdit(false)}
                className={`rounded-lg py-1.5 ${
                  !canEdit ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                }`}
              >
                Tylko podgląd
              </button>
              <button
                onClick={() => setCanEdit(true)}
                className={`rounded-lg py-1.5 ${
                  canEdit ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                }`}
              >
                Może edytować
              </button>
            </div>
            <button
              disabled={busy}
              onClick={() => void send()}
              className="rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              Udostępnij
            </button>
          </div>
        </div>
        {shares.length ? (
          <ul className="space-y-1.5">
            {shares.map((s) => (
              <li
                key={s.user_id}
                className="flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">
                  {s.display_name || s.username || "Użytkownik"}
                  {s.username ? <span className="text-muted-foreground"> @{s.username}</span> : null}
                </span>
                <button
                  onClick={() => void toggle(s)}
                  className="rounded-md bg-card px-2 py-0.5 text-[11px] text-primary"
                >
                  {s.can_edit ? "edycja" : "podgląd"}
                </button>
                <button
                  onClick={() => void removeShare(row.id, s.user_id).then(reload)}
                  aria-label="Cofnij dostęp"
                  className="text-muted-foreground hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function SetChip({
  s,
  readOnly,
  onPatch,
  onRemove,
  label,
}: {
  s: PlanSet;
  readOnly: boolean;
  onPatch: (p: Partial<PlanSet>) => void;
  onRemove: () => void;
  label: string;
}) {
  const parsed = parseRepsOrTime(s.reps);
  return (
    <div
      className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs ${
        s.warmup
          ? "border border-dashed border-muted-foreground/40 bg-transparent"
          : "bg-secondary"
      }`}
    >
      <button
        disabled={readOnly}
        onClick={() => onPatch({ warmup: !s.warmup })}
        title={
          s.warmup
            ? "Seria rozgrzewkowa – kliknij, by zmienić na roboczą"
            : "Oznacz jako rozgrzewkową"
        }
        className={`inline-flex items-center gap-0.5 font-semibold ${
          s.warmup ? "text-muted-foreground" : "text-primary"
        }`}
      >
        {s.warmup ? <Flame className="h-3 w-3" /> : null}
        {label}
      </button>
      <input
        readOnly={readOnly}
        value={s.reps}
        onChange={(e) => onPatch({ reps: e.target.value })}
        placeholder="—"
        aria-label="Powtórzenia / Czas"
        className="w-12 bg-transparent text-center outline-none"
      />
      {parsed.timeSec ? <Timer className="h-3 w-3 text-primary" /> : null}
      <span className="text-muted-foreground">×</span>
      <input
        readOnly={readOnly}
        value={s.weight}
        onChange={(e) => onPatch({ weight: e.target.value })}
        placeholder="—"
        className="w-12 bg-transparent text-center outline-none"
      />
      <span className="text-muted-foreground">kg</span>
      {!readOnly ? (
        <button
          onClick={onRemove}
          aria-label="Usuń serię"
          className="text-muted-foreground hover:text-danger"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}

function ClientEditor({
  row,
  onChange,
  onRemove,
  onShare,
  onStartDay,
  onStartFree,
  onPublishUpdate,
}: {
  row: PlanRow;
  onChange: (c: Client) => void;
  onRemove: () => void;
  onShare: () => void;
  onStartDay: (dayId: string, data: Client) => void | Promise<void>;
  onStartFree: (data: Client) => void | Promise<void>;
  onPublishUpdate?: (data: Client) => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const client = row.data;
  const readOnly = row.access === "view";
  const setDays = (days: PlanDay[]) => onChange({ ...client, days });
  const patchDay = (d: PlanDay) => setDays(client.days.map((x) => (x.id === d.id ? d : x)));

  const [clientHistory, setClientHistory] = useState<ClientSession[]>([]);
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);
  /** Zwijanie dni planu – true = zwinięty (persystencja + chmura) */
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>(() =>
    getCollapsedPlanDays(row.id),
  );

  useEffect(() => {
    setCollapsedDays(getCollapsedPlanDays(row.id));
  }, [row.id]);

  const toggleDay = (dayId: string) => {
    setCollapsedDays((prev) => {
      const nextCollapsed = !prev[dayId];
      setCollapsedPlanDay(row.id, dayId, nextCollapsed);
      touchUiPrefsLocal();
      if (user?.id) void flushSync(user.id);
      return { ...prev, [dayId]: nextCollapsed };
    });
  };

  const refreshHistory = async () => {
    const clientName = client.name || "";
    if (user) {
      try {
        setClientHistory(
          await syncClientSessionsFromCloud(row.id, {
            ownerId: user.id,
            clientName,
          }),
        );
        return;
      } catch (e) {
        console.error(e);
      }
    }
    setClientHistory(loadClientSessions(row.id, clientName));
  };

  useEffect(() => {
    void refreshHistory();
    const onVis = () => {
      if (document.visibilityState === "visible") void refreshHistory();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [row.id, user?.id]);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <input
            readOnly={readOnly}
            value={client.name}
            onChange={(e) => onChange({ ...client, name: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-lg font-semibold text-foreground outline-none"
          />
          {row.access === "owner" ? (
            <>
              <button
                type="button"
                onClick={() => void onPublishUpdate?.(client)}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary"
                title="Wyślij aktualną wersję planu do otrzymanych planów podopiecznych"
              >
                <Upload className="h-3.5 w-3.5" /> Udostępnij uaktualnienie
              </button>
              <button
                type="button"
                onClick={onShare}
                className="inline-flex items-center gap-1 rounded-lg bg-primary/15 px-2.5 py-1.5 text-xs font-medium text-primary"
              >
                <Share2 className="h-3.5 w-3.5" /> Udostępnij plan
              </button>
            </>
          ) : row.access === "local" ? (
            <button
              onClick={() => toast.info("Zaloguj się w Profilu, aby udostępniać plany")}
              className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2.5 py-1.5 text-xs text-muted-foreground"
            >
              <Share2 className="h-3.5 w-3.5" /> Udostępnij plan
            </button>
          ) : (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
              {readOnly ? "tylko podgląd" : "możesz edytować"}
            </span>
          )}
          <button
            onClick={onRemove}
            aria-label="Usuń plan"
            className="p-1.5 text-muted-foreground hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {!readOnly ? (
          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Trening z podopiecznym
            </p>
            <div className="flex flex-wrap gap-2">
              {client.days
                .filter((d) => d.exercises.length > 0)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => void onStartDay(d.id, client)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    Start: {d.name || d.weekday || "Dzień"}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => void onStartFree(client)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-foreground hover:border-primary"
              >
                Wolny trening
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Start ładuje ćwiczenia i cele z wybranego dnia planu. Wolny trening otwiera pustą sesję z pełnymi opcjami.
            </p>
          </div>
        ) : null}

        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Historia treningów
            </p>
            <button
              type="button"
              onClick={() => void refreshHistory()}
              className="text-[11px] font-medium text-primary"
            >
              Odśwież
            </button>
          </div>
          {clientHistory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
              Brak zapisanych treningów. Sesje z trenerem (Start) i raporty od podopiecznego pojawią się tu po synchronizacji.
            </p>
          ) : (
            <ul className="space-y-2">
              {clientHistory.map((s) => {
                const vol = Math.round(
                  s.exercises.reduce((sum, ex) => sum + volume(ex.sets), 0),
                );
                const setsCount = s.exercises.reduce(
                  (n, ex) => n + workingSets(ex.sets).length,
                  0,
                );
                const open = openHistoryId === s.id;
                return (
                  <li
                    key={s.id}
                    className={`rounded-xl border px-3 py-2 ${
                      s.fromClient
                        ? "border-border bg-secondary/30"
                        : "border-primary/25 bg-primary/5"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => setOpenHistoryId(open ? null : s.id)}
                      >
                        <p className="text-sm font-medium text-foreground">
                          {s.date} · {s.dayName}
                        </p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {vol.toLocaleString("pl-PL")} kg · {setsCount} serii ·{" "}
                          {s.exercises.length} ćw.
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            s.fromClient
                              ? "bg-secondary text-muted-foreground"
                              : "bg-primary/15 text-primary"
                          }`}
                        >
                          {s.fromClient ? "Trening bez trenera" : "Trening z trenerem"}
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        {!readOnly ? (
                          <Link
                            to="/trening-podopieczny"
                            search={{ plan: row.id, session: s.id }}
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                            title="Edytuj trening"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                        ) : null}

                        {!readOnly ? (
                          <button
                            type="button"
                            aria-label="Usuń sesję"
                            className="shrink-0 p-1.5 text-muted-foreground hover:text-danger"
                            onClick={() => {
                              if (!confirm(`Usunąć trening z ${s.date}?`)) return;
                              void (async () => {
                                try {
                                  await removeClientSessionWithCloud(s.id, user?.id);
                                  await refreshHistory();
                                  toast.success("Usunięto z historii");
                                } catch {
                                  toast.error("Nie udało się usunąć z chmury");
                                }
                              })();
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {open ? (
                      <ul className="mt-2 space-y-1 border-t border-border pt-2">
                        {s.exercises.map((ex, i) => (
                          <li key={ex.id || i} className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {i + 1}. {ex.name}
                            </span>
                            {" — "}
                            {workingSets(ex.sets)
                              .map((set) => `${formatRepsOrTime(set)}×${set.weight}kg`)
                              .join(", ") || "brak serii"}
                          </li>
                        ))}
                        {s.note ? (
                          <li className="text-[11px] italic text-muted-foreground">
                            Notatka: {s.note}
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {row.access === "owner" || row.access === "local" ? (
          <ClientIntake client={client} onChange={onChange} />
        ) : null}
      </div>

      {client.days.map((d) => {
        const dayTonnage = d.exercises.reduce(
          (sum, ex) => sum + ex.sets.reduce((a, s) => a + setTonnage(s), 0),
          0,
        );
        const collapsed = Boolean(collapsedDays[d.id]);
        return (
          <article key={d.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleDay(d.id)}
                aria-label={collapsed ? "Rozwiń dzień" : "Zwiń dzień"}
                aria-expanded={!collapsed}
                className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                {collapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              <input
                readOnly={readOnly}
                value={d.name}
                onChange={(e) => patchDay({ ...d, name: e.target.value })}
                onDoubleClick={() => toggleDay(d.id)}
                placeholder="Nazwa dnia (np. Pon – Push)"
                className="min-w-0 flex-1 bg-transparent font-semibold text-foreground outline-none"
              />
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {d.exercises.length} ćw. · {Math.round(dayTonnage)} kg
              </span>
              {!readOnly ? (
                <>
                  <button
                    type="button"
                    onClick={() => copyDay(d.id)}
                    aria-label="Kopiuj dzień"
                    title="Kopiuj ćwiczenia do innego dnia"
                    className="p-1.5 text-muted-foreground hover:text-primary"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setDays(client.days.filter((x) => x.id !== d.id))}
                    aria-label="Usuń dzień"
                    className="p-1.5 text-muted-foreground hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              ) : null}
            </div>

            {!collapsed ? (
            <div className="mt-3 space-y-3">
              {d.exercises.map((ex, ei) => {
                const patchEx = (p: Partial<PlanExercise>) =>
                  patchDay({
                    ...d,
                    exercises: d.exercises.map((x) => (x.id === ex.id ? { ...x, ...p } : x)),
                  });
                const patchSet = (si: number, p: Partial<PlanSet>) =>
                  patchEx({ sets: ex.sets.map((x, i) => (i === si ? { ...x, ...p } : x)) });
                const indexed = ex.sets.map((s, i) => ({ s, i }));
                const warm = indexed.filter((x) => x.s.warmup);
                const work = indexed.filter((x) => !x.s.warmup);
                const tonnage = ex.sets.reduce((a, s) => a + setTonnage(s), 0);
                const renderSet = (
                  { s, i }: { s: PlanSet; i: number },
                  label: string,
                ) => (
                  <SetChip
                    key={i}
                    s={s}
                    label={label}
                    readOnly={readOnly}
                    onPatch={(p) => patchSet(i, p)}
                    onRemove={() => patchEx({ sets: ex.sets.filter((_, k) => k !== i) })}
                  />
                );
                return (
                  <div key={ex.id} className="rounded-xl border border-border p-3 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-primary">{ei + 1}.</span>
                      <input
                        readOnly={readOnly}
                        list="plan-ex-names"
                        value={ex.name}
                        onChange={(e) => patchEx({ name: e.target.value })}
                        placeholder="Dodaj ćwiczenie…"
                        className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
                      />
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {Math.round(tonnage)} kg
                      </span>
                      {!readOnly ? (
                        <button
                          onClick={() =>
                            patchDay({
                              ...d,
                              exercises: d.exercises.filter((x) => x.id !== ex.id),
                            })
                          }
                          aria-label="Usuń ćwiczenie"
                          className="p-1 text-muted-foreground hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>

                    {/* POLE ZAKRESU ORAZ CZASU PRZERWY DLA CAŁEGO ĆWICZENIA */}
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/60">
                      <div>
                        <label className="block text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                          Zakres (np. 8-12)
                        </label>
                        <input
                          readOnly={readOnly}
                          value={ex.range ?? ex.coachRange ?? ""}
                          onChange={(e) => patchEx({ range: e.target.value })}
                          placeholder="np. 8-12 / 45s"
                          className="w-full rounded-lg border border-input bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                          Czas przerwy
                        </label>
                        <input
                          readOnly={readOnly}
                          value={ex.rest ?? ex.coachRest ?? ""}
                          onChange={(e) => patchEx({ rest: e.target.value })}
                          placeholder="np. 90s lub 2 min"
                          className="w-full rounded-lg border border-input bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>
                    </div>

                    {/* DODATKOWE POLE NA UWAGI / NOTATKĘ DLA PODOPIECZNEGO */}
                    <div>
                      <label className="block text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                        Uwagi dla podopiecznego
                      </label>
                      <input
                        readOnly={readOnly}
                        value={ex.note ?? ex.coachNote ?? ""}
                        onChange={(e) => patchEx({ note: e.target.value })}
                        placeholder="np. wolna faza negatywna, pełen zakres ruchu"
                        className="w-full rounded-lg border border-input bg-secondary px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                      />
                    </div>

                    <div className="space-y-2">
                      {warm.length ? (
                        <div>
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Rozgrzewka
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {warm.map((item, wi) =>
                              renderSet(item, `R${wi + 1}`),
                            )}
                          </div>
                        </div>
                      ) : null}
                      <div>
                        {warm.length ? (
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Serie robocze
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-1.5">
                          {work.map((item, wi) =>
                            renderSet(item, `${wi + 1}`),
                          )}
                          {!readOnly ? (
                            <button
                              onClick={() => {
                                const last = ex.sets[ex.sets.length - 1];
                                patchEx({
                                  sets: [
                                    ...ex.sets,
                                    {
                                      reps: last?.reps ?? "",
                                      weight: last?.weight ?? "",
                                      warmup: false,
                                    },
                                  ],
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                            >
                              <Plus className="h-3 w-3" /> Seria
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {!readOnly ? (
                <button
                  onClick={() =>
                    patchDay({
                      ...d,
                      exercises: [
                        ...d.exercises,
                        {
                          id: uid(),
                          name: "", note: "",
                          sets: [{ reps: "", weight: "", warmup: false }],
                          coachRange: "",
                          coachRest: "",
                          coachNote: "",
                        },
                      ],
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
                >
                  <Plus className="h-3.5 w-3.5" /> Dodaj ćwiczenie
                </button>
              ) : null}
            </div>
            ) : null}
          </article>
        );
      })}

      {!readOnly ? (
        <button
          onClick={() =>
            setDays([
              ...client.days,
              { id: uid(), name: `Dzień ${client.days.length + 1}`, exercises: [] },
            ])
          }
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-primary/50 text-sm font-medium text-primary py-3"
        >
          <Plus className="h-4 w-4" /> Dodaj dzień treningowy
        </button>
      ) : null}
    </div>
  );
}
