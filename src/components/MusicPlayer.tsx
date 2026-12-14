import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Music2, X } from "lucide-react";
import {
  EMPTY_MUSIC,
  loadMusicState,
  MUSIC_CHANGED,
  saveMusicState,
  type MusicState,
} from "@/lib/music-player";

/**
 * Globalny odtwarzacz – montowany w __root, więc iframe nie ginie
 * przy zmianie zakładki i muzyka gra dalej.
 */
export function MusicPlayer() {
  const [state, setState] = useState<MusicState>(EMPTY_MUSIC);

  useEffect(() => {
    setState(loadMusicState());
    const onChange = () => setState(loadMusicState());
    window.addEventListener(MUSIC_CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(MUSIC_CHANGED, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  if (!state.open || !state.embedUrl || !state.source) return null;

  const isSpotify = state.source === "spotify";
  // Spotify green / YouTube Music red
  const accent = isSpotify ? "#1DB954" : "#FF0033";
  const accentSoft = isSpotify ? "rgba(29,185,84,0.15)" : "rgba(255,0,51,0.12)";
  const border = isSpotify ? "rgba(29,185,84,0.35)" : "rgba(255,0,51,0.35)";
  const label = isSpotify ? "Spotify" : "YouTube Music";

  const close = () => {
    const next = { ...state, open: false };
    saveMusicState(next);
    setState(next);
  };

  const toggleMin = () => {
    const next = { ...state, minimized: !state.minimized };
    saveMusicState(next);
    setState(next);
  };

  return (
    <div
      className="fixed inset-x-0 z-40 px-3"
      style={{ bottom: "calc(3.75rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <div
        className="mx-auto max-w-2xl overflow-hidden rounded-2xl border shadow-lg backdrop-blur-md"
        style={{
          borderColor: border,
          background: isSpotify
            ? "linear-gradient(180deg, rgba(29,185,84,0.12) 0%, rgba(18,18,18,0.95) 40%)"
            : "linear-gradient(180deg, rgba(255,0,51,0.12) 0%, rgba(18,18,18,0.95) 40%)",
        }}
      >
        <div className="flex items-center gap-2 px-3 py-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{ background: accentSoft, color: accent }}
          >
            <Music2 className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold" style={{ color: accent }}>
              {label}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              Gra także po zmianie zakładki · sterowanie w odtwarzaczu
            </p>
          </div>
          <button
            type="button"
            onClick={toggleMin}
            className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground"
            aria-label={state.minimized ? "Rozwiń" : "Zwiń"}
            title={state.minimized ? "Rozwiń" : "Zwiń"}
          >
            {state.minimized ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive"
            aria-label="Zamknij odtwarzacz"
            title="Zamknij"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Iframe zawsze w DOM (display none gdy zminimalizowany) – muzyka nie urywa się */}
        <div
          className={state.minimized ? "hidden" : "block"}
          style={{ background: "#000" }}
        >
          {isSpotify ? (
            <iframe
              title="Spotify"
              src={state.embedUrl}
              width="100%"
              height="152"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              style={{ border: 0, display: "block" }}
            />
          ) : (
            <iframe
              title="YouTube Music"
              src={state.embedUrl}
              width="100%"
              height="200"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              style={{ border: 0, display: "block" }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
