/** Preferencje i URL odtwarzacza muzyki (Spotify / YouTube). */

export type MusicSource = "spotify" | "youtube" | null;

export type MusicState = {
  source: MusicSource;
  /** Oryginalny link wpisany przez użytkownika */
  inputUrl: string;
  /** Gotowy URL do iframe embed */
  embedUrl: string;
  /** Czy mini-odtwarzacz jest widoczny */
  open: boolean;
  /** Zminimalizowany pasek (iframe w tle nadal gra) */
  minimized: boolean;
};

const KEY = "workout-music-player-v1";

export const EMPTY_MUSIC: MusicState = {
  source: null,
  inputUrl: "",
  embedUrl: "",
  open: false,
  minimized: false,
};

export function loadMusicState(): MusicState {
  if (typeof window === "undefined") return { ...EMPTY_MUSIC };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_MUSIC };
    const p = JSON.parse(raw) as Partial<MusicState>;
    return {
      source: p.source === "spotify" || p.source === "youtube" ? p.source : null,
      inputUrl: typeof p.inputUrl === "string" ? p.inputUrl : "",
      embedUrl: typeof p.embedUrl === "string" ? p.embedUrl : "",
      open: Boolean(p.open && p.embedUrl),
      minimized: Boolean(p.minimized),
    };
  } catch {
    return { ...EMPTY_MUSIC };
  }
}

export function saveMusicState(state: MusicState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent("music-player-change"));
  } catch {
    /* quota */
  }
}

export const MUSIC_CHANGED = "music-player-change";

/** Rozpoznaj źródło i zbuduj embed URL. */
export function parseMusicUrl(raw: string): {
  source: MusicSource;
  embedUrl: string;
  error?: string;
} {
  const url = raw.trim();
  if (!url) return { source: null, embedUrl: "", error: "Wklej link do playlisty lub utworu." };

  // —— Spotify ——
  // open.spotify.com/playlist|track|album|episode|show/ID
  // spotify:playlist:ID
  const spotifyUri = url.match(/^spotify:(playlist|track|album|episode|show):([a-zA-Z0-9]+)/i);
  if (spotifyUri) {
    const kind = spotifyUri[1]!.toLowerCase();
    const id = spotifyUri[2]!;
    return {
      source: "spotify",
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
    };
  }
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    const host = u.hostname.replace(/^www\./, "");

    if (host.includes("spotify.com")) {
      // /playlist/xxx or /track/xxx
      const m = u.pathname.match(/\/(playlist|track|album|episode|show)\/([a-zA-Z0-9]+)/);
      if (m) {
        return {
          source: "spotify",
          embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0`,
        };
      }
      return { source: null, embedUrl: "", error: "Nie rozpoznałem linku Spotify (playlista / utwór / album)." };
    }

    // —— YouTube / YouTube Music ——
    if (
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.includes("music.youtube.com")
    ) {
      const list = u.searchParams.get("list");
      let videoId =
        u.searchParams.get("v") ||
        (host.includes("youtu.be") ? u.pathname.replace(/^\//, "").split("/")[0] : null);

      // music.youtube.com/watch?v= or /playlist?list=
      if (!videoId && u.pathname.includes("/watch")) {
        videoId = u.searchParams.get("v");
      }
      // /embed/ID
      const embedPath = u.pathname.match(/\/embed\/([a-zA-Z0-9_-]+)/);
      if (embedPath) videoId = embedPath[1]!;

      if (list && list.startsWith("PL")) {
        // playlista
        const base = videoId
          ? `https://www.youtube.com/embed/${videoId}?list=${list}`
          : `https://www.youtube.com/embed/videoseries?list=${list}`;
        return {
          source: "youtube",
          embedUrl: `${base}&autoplay=0&rel=0&modestbranding=1`,
        };
      }
      if (videoId) {
        return {
          source: "youtube",
          embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`,
        };
      }
      return {
        source: null,
        embedUrl: "",
        error: "Podaj link do filmu lub playlisty YouTube / YouTube Music.",
      };
    }
  } catch {
    return { source: null, embedUrl: "", error: "Nieprawidłowy adres URL." };
  }

  return {
    source: null,
    embedUrl: "",
    error: "Obsługiwane: Spotify i YouTube / YouTube Music.",
  };
}
