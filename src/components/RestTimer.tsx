import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Timer, X } from "lucide-react";
import {
  DEFAULT_REST,
  formatRest,
  loadRest,
  loadRestEnabled,
  notifyRestOver,
  playSound,
  vibrate,
  type RestSettings,
} from "@/lib/rest-settings";

/**
 * Kompaktowy timer przerwy.
 * Odliczanie oparte o Date.now() — działa też gdy ekran telefonu jest wyłączony
 * (JS w tle bywa throttlowany, ale po powrocie dogania realny czas).
 */
export function RestTimer({
  onSave,
  onClearSaved,
  compact = false,
  autoSignal = 0,
  /** Zapisany / docelowy czas przerwy (sekundy). */
  presetSec,
  /** Gdy true — przerwa już zapisana przy serii; nie auto-startuj kolejnego timera. */
  saved = false,
}: {
  onSave?: (sec: number) => void;
  onClearSaved?: () => void;
  compact?: boolean;
  autoSignal?: number;
  presetSec?: number;
  saved?: boolean;
}) {
  const [settings, setSettings] = useState<RestSettings>(DEFAULT_REST);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  /** Uplynięte sekundy (wyliczane z wall-clock). */
  const [sec, setSec] = useState(0);
  const startAtRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const targetSec =
    typeof presetSec === "number" && presetSec > 0 ? presetSec : settings.seconds;

  useEffect(() => {
    setSettings(loadRest());
  }, []);

  /** Tick oparty o czas systemowy — odporny na uśpienie ekranu. */
  useEffect(() => {
    if (!running || startAtRef.current == null) return;

    const tick = () => {
      if (startAtRef.current == null) return;
      const elapsed = Math.floor((Date.now() - startAtRef.current) / 1000);
      setSec(elapsed);
    };

    tick();
    const id = window.setInterval(tick, 250);

    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    const onFocus = () => tick();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
    };
  }, [running]);

  /** Koniec przerwy → sygnał + auto-zapis pod serią. */
  useEffect(() => {
    if (!running || firedRef.current || sec < targetSec) return;
    firedRef.current = true;
    setDone(true);
    setRunning(false);
    const s = loadRest();
    if (s.soundOn) playSound(s.sound, s.volume);
    if (s.vibrate) vibrate();
    if (s.notify) notifyRestOver();
    // zapisujemy docelowy czas przerwy (ustawiony), nie „overtime”
    onSaveRef.current?.(targetSec);
  }, [sec, running, targetSec]);

  const remaining = Math.max(0, targetSec - sec);
  const pct = Math.min(100, (sec / Math.max(1, targetSec)) * 100);

  const reset = () => {
    setRunning(false);
    setSec(0);
    setDone(false);
    firedRef.current = false;
    startAtRef.current = null;
  };

  const start = () => {
    setSettings(loadRest());
    firedRef.current = false;
    setDone(false);
    setSec(0);
    startAtRef.current = Date.now();
    setRunning(true);
  };

  // Auto-start po serii — tylko gdy przerwa NIE jest już zapisana przy tej serii
  useEffect(() => {
    if (!autoSignal) return;
    if (saved) return;
    if (!loadRestEnabled()) return;
    if (!loadRest().autoStart) return;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSignal]);

  // Zapisana przerwa przy serii — pokaż chip, bez odliczania
  if (saved && !running && !done) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary">
        <Timer className="h-3.5 w-3.5" />
        {formatRest(typeof presetSec === "number" && presetSec > 0 ? presetSec : targetSec)}
        {onClearSaved ? (
          <button
            type="button"
            onClick={onClearSaved}
            aria-label="Usuń zapis przerwy"
            title="Usuń zapis — pokaże się timer do ponownego odliczenia"
            className="rounded-md p-0.5 text-primary/80 hover:bg-primary/20 hover:text-primary"
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </span>
    );
  }

  if (!running && !done) {
    return (
      <button
        type="button"
        onClick={start}
        title={`Start przerwy (${formatRest(targetSec)})`}
        className={`inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary ${
          compact ? "" : "px-2.5 py-1.5 text-xs"
        }`}
      >
        <Timer className="h-3.5 w-3.5" />
        {compact ? formatRest(targetSec) : `Przerwa ${formatRest(targetSec)}`}
      </button>
    );
  }

  return (
    <div
      className={`relative flex items-center gap-1.5 overflow-hidden rounded-lg border px-2 py-1 text-[11px] ${
        done ? "border-primary bg-primary/15" : "border-primary/50 bg-secondary"
      }`}
    >
      <span
        className="absolute inset-y-0 left-0 bg-primary/20 transition-[width] duration-200"
        style={{ width: `${pct}%` }}
        aria-hidden
      />
      <Timer className="relative h-3.5 w-3.5 text-primary" />
      <span className="relative font-semibold tabular-nums text-foreground">
        {done ? `+${formatRest(Math.max(0, sec - targetSec))}` : formatRest(remaining)}
      </span>
      {done ? (
        <span className="relative font-semibold uppercase text-primary">czas na serię</span>
      ) : null}
      <button
        type="button"
        onClick={reset}
        aria-label="Reset przerwy"
        className="relative rounded-md p-0.5 text-muted-foreground hover:text-foreground"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={start}
        aria-label="Zacznij przerwę od nowa"
        className="relative rounded-md p-0.5 text-muted-foreground hover:text-foreground"
      >
        <Play className="h-3.5 w-3.5" />
      </button>
      {onSave ? (
        <button
          type="button"
          onClick={() => {
            onSave(sec > 0 ? sec : targetSec);
            reset();
          }}
          className="relative rounded-md px-1 py-0.5 font-medium text-primary hover:bg-background"
        >
          Zapisz
        </button>
      ) : null}
    </div>
  );
}
