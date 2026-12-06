/**
 * Raport pojedynczego treningu — podgląd tekstowy, PDF, udostępnianie do trenera.
 */
import {
  formatDatePL,
  formatRepsOrTime,
  planForDate,
  sessionVolume,
  workingSets,
  type Session,
  type WeekPlan,
} from "./workout-store";

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
}

export type ReportMeta = {
  /** Nazwa wyświetlana konta, z którego pobrano raport */
  athleteName?: string;
  trainerHint?: string;
};

function formatDuration(session: Session): string | null {
  if (session.durationSec && session.durationSec > 0) {
    const m = Math.floor(session.durationSec / 60);
    const s = session.durationSec % 60;
    return `${m} min ${String(s).padStart(2, "0")} s`;
  }
  if (session.startTime && session.endTime) {
    const ms =
      new Date(session.endTime).getTime() - new Date(session.startTime).getTime();
    if (ms > 0) {
      const m = Math.floor(ms / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      return `${m} min ${String(s).padStart(2, "0")} s`;
    }
  }
  return null;
}

/** Fragment bezpieczny do nazwy pliku (bez spacji i znaków specjalnych). */
export function sanitizeFilePart(raw: string): string {
  const s = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return s || "Konto";
}

/**
 * Nazwa pliku: NazwaWyswietlana_YYYY-MM-DD.pdf
 * (data = dzień treningu z sesji)
 */
export function buildReportFileName(sessionDate: string, displayName?: string): string {
  const name = sanitizeFilePart((displayName || "").trim() || "Konto");
  const date = (sessionDate || "").trim() || "data";
  return `${name}_${date}.pdf`;
}

/** Zwykły tekst raportu — do schowka, maila, WhatsApp. */
export function buildSessionReportText(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta = {},
): string {
  const dayLabel = planForDate(session.date, plan);
  const vol = Math.round(Number(sessionVolume(session)) || 0);
  const dur = formatDuration(session);
  const lines: string[] = [];
  lines.push("📋 RAPORT TRENINGOWY");
  lines.push("—".repeat(28));
  if (meta.athleteName?.trim()) {
    lines.push(`Konto / podopieczny: ${meta.athleteName.trim()}`);
  }
  lines.push(`Data: ${formatDatePL(session.date)}`);
  lines.push(`Dzień: ${dayLabel}`);
  if (session.deload) lines.push("Tryb: DELOAD (~50%)");
  if (session.rest) lines.push("Tryb: BEZ TRENINGU");
  lines.push(`Ćwiczenia: ${session.exercises.length}`);
  lines.push(`Objętość: ${vol.toLocaleString("pl-PL")} kg`);
  if (dur) lines.push(`Czas: ${dur}`);
  if (meta.trainerHint?.trim()) lines.push(`Plan / trener: ${meta.trainerHint.trim()}`);
  lines.push("");

  session.exercises.forEach((ex, i) => {
    lines.push(`${i + 1}. ${ex.name?.trim() || "Ćwiczenie"}`);
    if (ex.coachRange?.trim()) lines.push(`   Zakres: ${ex.coachRange.trim()}`);
    const sets = ex.sets || [];
    sets.forEach((set, si) => {
      const tag = set.warmup ? "R" : String(si + 1);
      const body = `${formatRepsOrTime(set)}×${set.weight} kg`;
      const note = set.note?.trim() ? ` — ${set.note.trim()}` : "";
      lines.push(`   ${tag}) ${body}${note}`);
    });
    if (ex.coachNote?.trim()) lines.push(`   Uwagi: ${ex.coachNote.trim()}`);
    lines.push("");
  });

  if (session.note?.trim()) {
    lines.push("Notatka:");
    lines.push(session.note.trim());
    lines.push("");
  }

  lines.push("—".repeat(28));
  lines.push(`Wygenerowano: ${new Date().toLocaleString("pl-PL")}`);
  lines.push("(Set Weight Journal)");
  return lines.join("\n");
}

/**
 * PDF jednego dnia.
 * Otwiera podgląd z domyślną nazwą pliku: NazwaWyswietlana_YYYY-MM-DD.pdf
 * (w oknie druku: „Zapisz jako PDF”).
 * Zwraca zaproponowaną nazwę pliku.
 */
export function exportSessionReportPdf(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta = {},
): string {
  if (typeof window === "undefined") return "";
  const dayLabel = planForDate(session.date, plan);
  const vol = Math.round(Number(sessionVolume(session)) || 0);
  const dur = formatDuration(session);
  const fileName = buildReportFileName(session.date, meta.athleteName);
  const titleForSave = fileName.replace(/\.pdf$/i, "");
  const heading = `Raport treningowy — ${formatDatePL(session.date)}`;

  const rows = session.exercises
    .map((ex, i) => {
      const sets = (ex.sets || [])
        .map(
          (set, si) =>
            `${set.warmup ? "R" : si + 1}. ${esc(formatRepsOrTime(set))}×${esc(set.weight)} kg${
              set.note ? ` (${esc(set.note)})` : ""
            }`,
        )
        .join("<br/>");
      const range = ex.coachRange?.trim()
        ? `<div class="muted">Zakres: ${esc(ex.coachRange)}</div>`
        : "";
      return `<tr>
        <td class="num">${i + 1}</td>
        <td>${esc(ex.name || "—")}${range}</td>
        <td>${sets || "—"}</td>
        <td class="num">${workingSets(ex.sets || []).length}</td>
      </tr>`;
    })
    .join("");

  const flags = [
    session.deload ? "Deload" : null,
    session.rest ? "Bez treningu" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const accountLine = meta.athleteName?.trim()
    ? `<p class="meta account">Raport z konta: <strong>${esc(meta.athleteName.trim())}</strong></p>`
    : `<p class="meta account">Raport z konta: <strong>niezalogowano / brak nazwy</strong></p>`;

  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${esc(titleForSave)}</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:28px;line-height:1.4}
    h1{font-size:20px;margin:0 0 6px}
    h2{font-size:14px;margin:16px 0 6px}
    .meta{font-size:12px;color:#555;margin:0 0 4px}
    .account{font-size:13px;color:#111;margin:8px 0}
    .box{border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;margin:12px 0;background:#fafafa}
    table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}
    th,td{border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}
    th{background:#f4f4f5}
    td.num,th:last-child{width:56px;text-align:center}
    .muted{font-size:11px;color:#666;margin-top:2px}
    .hint{font-size:11px;color:#888;margin-top:16px}
    @page{margin:14mm}
    @media print{
      .no-print{display:none!important}
    }
  </style></head><body>
  <h1>${esc(heading)}</h1>
  ${accountLine}
  <p class="meta">${esc(dayLabel)}${flags ? ` · ${esc(flags)}` : ""}</p>
  ${meta.trainerHint?.trim() ? `<p class="meta">Plan / trener: ${esc(meta.trainerHint)}</p>` : ""}
  <div class="box">
    <p class="meta" style="margin:0">Objętość: <strong>${esc(vol.toLocaleString("pl-PL"))} kg</strong>
    · Ćwiczenia: <strong>${session.exercises.length}</strong>
    ${dur ? ` · Czas: <strong>${esc(dur)}</strong>` : ""}</p>
  </div>
  <table>
    <thead><tr><th>#</th><th>Ćwiczenie</th><th>Serie</th><th>Rob.</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="4">Brak ćwiczeń</td></tr>`}</tbody>
  </table>
  ${
    session.note?.trim()
      ? `<h2>Notatka</h2><p class="meta" style="color:#111;white-space:pre-wrap">${esc(session.note)}</p>`
      : ""
  }
  <p class="meta" style="margin-top:20px">Wygenerowano ${esc(new Date().toLocaleString("pl-PL"))} · Set Weight Journal</p>
  <p class="meta">Plik: <strong>${esc(fileName)}</strong></p>
  <p class="hint no-print">W oknie druku wybierz „Zapisz jako PDF”. Sugerowana nazwa pliku jest ustawiona jako tytuł dokumentu.</p>
  <script>
    document.title = ${JSON.stringify(titleForSave)};
    window.onload = function () {
      window.focus();
      setTimeout(function () { window.print(); }, 200);
    };
  <\/script>
  </body></html>`;

  const win = window.open("", "_blank");
  if (!win) {
    throw new Error("Popup zablokowany — zezwól na okna podręczne, żeby pobrać PDF.");
  }
  win.document.write(html);
  win.document.close();
  try {
    win.document.title = titleForSave;
  } catch {
    /* ignore */
  }
  return fileName;
}

/** Udostępnij raport (system share / schowek). */
export async function shareSessionReport(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta = {},
): Promise<"shared" | "copied" | "cancelled"> {
  const text = buildSessionReportText(session, plan, meta);
  const title = `Raport treningowy — ${formatDatePL(session.date)}`;
  const nav = navigator as Navigator & {
    share?: (data: { title?: string; text?: string }) => Promise<void>;
    canShare?: (data: { title?: string; text?: string }) => boolean;
  };

  if (typeof nav.share === "function") {
    try {
      const data = { title, text };
      if (!nav.canShare || nav.canShare(data)) {
        await nav.share(data);
        return "shared";
      }
    } catch (e) {
      const name = (e as { name?: string })?.name;
      if (name === "AbortError") return "cancelled";
    }
  }

  await navigator.clipboard.writeText(text);
  return "copied";
}

export async function copySessionReport(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta = {},
): Promise<void> {
  const text = buildSessionReportText(session, plan, meta);
  await navigator.clipboard.writeText(text);
}

/** mailto: z treścią raportu (gdy znasz e-mail trenera). */
export function openMailtoReport(
  session: Session,
  plan: WeekPlan,
  meta: ReportMeta = {},
  email?: string,
): void {
  const text = buildSessionReportText(session, plan, meta);
  const subject = encodeURIComponent(`Raport treningowy — ${formatDatePL(session.date)}`);
  const body = encodeURIComponent(text);
  const to = email?.trim() ? encodeURIComponent(email.trim()) : "";
  window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
}
