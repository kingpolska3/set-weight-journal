/**
 * Inteligentny kalendarz rezerwacji treningów personalnych.
 * Local-first + opcjonalna chmura (Supabase) + eksport do Google Calendar (ICS / link).
 */
import { supabase } from "@/integrations/supabase/client";

// ——— Typy ———

export type BookingStatus =
  | "pending" // klient zarezerwował, czeka na potwierdzenie trenera
  | "confirmed" // trener potwierdził
  | "declined" // trener odrzucił
  | "cancelled" // anulowane (klient lub trener)
  | "completed"; // odbyte

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = niedziela

/** Powtarzalna dostępność w tygodniu (np. Pn 8:00–12:00 i 16:00–20:00). */
export type WeeklySlot = {
  id: string;
  dayOfWeek: DayOfWeek;
  startMin: number; // minuty od 00:00, np. 9*60 = 540
  endMin: number;
};

/** Wyłączenie dnia / okresu (urlop, wyjazd) albo jednorazowy inny zakres godzin. */
export type DateOverride = {
  id: string;
  /** Początek okresu (YYYY-MM-DD) */
  date: string;
  /** Koniec okresu włącznie; brak = tylko dzień `date` */
  endDate?: string;
  /** true = niedostępny cały dzień/okres; false = własny zakres godzin (tylko pojedynczy dzień) */
  unavailable: boolean;
  startMin?: number;
  endMin?: number;
  /** Powód, np. „wakacje”, „wyjazd służbowy” */
  note?: string;
};

export type TrainerAvailability = {
  trainerId: string;
  trainerName: string;
  /** Długość sesji w minutach */
  sessionMinutes: number;
  /** Bufor między sesjami (sprzątanie / dojazd) */
  bufferMinutes: number;
  /** Jak daleko w przód można rezerwować (dni) */
  bookAheadDays: number;
  /** Minimalny czas przed startem na rezerwację (godziny) */
  minNoticeHours: number;
  weekly: WeeklySlot[];
  overrides: DateOverride[];
  /** @deprecated – używaj locations */
  location?: string;
  /** Lista siłowni / miejsc, w których trener prowadzi zajęcia */
  locations: string[];
  updatedAt: string;
};

export type Booking = {
  id: string;
  trainerId: string;
  trainerName: string;
  clientId: string;
  clientName: string;
  /** YYYY-MM-DD */
  date: string;
  /** minuty od 00:00 */
  startMin: number;
  endMin: number;
  status: BookingStatus;
  note?: string;
  location?: string;
  /** Powód odrzucenia podany przez trenera (widoczny dla klienta) */
  declineReason?: string;
  createdAt: string;
  updatedAt: string;
  /** Czy wysłano przypomnienie dzień przed */
  reminderSent?: boolean;
  /** ID wydarzenia w Google Calendar (gdy zsynchronizowane) */
  googleEventId?: string;
};

export type BookableSlot = {
  date: string;
  startMin: number;
  endMin: number;
  label: string;
};

// ——— Storage keys ———

const AVAIL_KEY = "trainer-availability-v1";
const BOOKINGS_KEY = "trainer-bookings-v1";

// ——— Utils ———

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d!);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function minutesToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function labelToMinutes(label: string): number {
  const [h, m] = label.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function weekdayPL(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d!);
  return ["Nd", "Pon", "Wt", "Śr", "Czw", "Pt", "Sob"][dt.getDay()] ?? "";
}

export function formatDatePL(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}

function dayOfWeek(iso: string): DayOfWeek {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d!).getDay() as DayOfWeek;
}

// ——— Availability CRUD ———

export function defaultAvailability(trainerId: string, trainerName: string): TrainerAvailability {
  return {
    trainerId,
    trainerName,
    sessionMinutes: 60,
    bufferMinutes: 15,
    bookAheadDays: 28,
    minNoticeHours: 12,
    weekly: [
      // Pn–Pt 8–12 i 16–20 jako przykład
      ...([1, 2, 3, 4, 5] as DayOfWeek[]).flatMap((dow) => [
        { id: uid(), dayOfWeek: dow, startMin: 8 * 60, endMin: 12 * 60 },
        { id: uid(), dayOfWeek: dow, startMin: 16 * 60, endMin: 20 * 60 },
      ]),
    ],
    overrides: [],
    location: "",
    locations: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalizeAvailability(a: TrainerAvailability): TrainerAvailability {
  let locations = Array.isArray(a.locations)
    ? a.locations.map((x) => String(x ?? ""))
    : [];
  // migracja ze starego pola location
  if (!locations.length && a.location?.trim()) {
    locations = [a.location.trim()];
  }
  const firstNamed = locations.map((x) => x.trim()).find(Boolean) || a.location || "";
  return {
    ...a,
    locations,
    location: firstNamed,
  };
}

/** Siłownie bez pustych wpisów (do rezerwacji / wyświetlania). */
export function activeLocations(a: TrainerAvailability): string[] {
  const locs = Array.isArray(a.locations) ? a.locations : [];
  const named = locs.map((x) => String(x).trim()).filter(Boolean);
  if (named.length) return named;
  if (a.location?.trim()) return [a.location.trim()];
  return [];
}

export function loadAvailability(trainerId: string): TrainerAvailability | null {
  if (typeof window === "undefined") return null;
  try {
    const all = JSON.parse(localStorage.getItem(AVAIL_KEY) || "{}") as Record<
      string,
      TrainerAvailability
    >;
    const row = all[trainerId];
    return row ? normalizeAvailability(row) : null;
  } catch {
    return null;
  }
}

export function saveAvailability(a: TrainerAvailability): void {
  if (typeof window === "undefined") return;
  try {
    const all = JSON.parse(localStorage.getItem(AVAIL_KEY) || "{}") as Record<
      string,
      TrainerAvailability
    >;
    const norm = normalizeAvailability({ ...a, updatedAt: new Date().toISOString() });
    const seen = new Set<string>();
    norm.weekly = (norm.weekly || []).filter((w) => {
      const k = `${w.dayOfWeek}:${w.startMin}:${w.endMin}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    all[a.trainerId] = norm;
    localStorage.setItem(AVAIL_KEY, JSON.stringify(all));
  } catch {
    /* quota */
  }
}

export function listPublicTrainers(): TrainerAvailability[] {
  if (typeof window === "undefined") return [];
  try {
    const all = JSON.parse(localStorage.getItem(AVAIL_KEY) || "{}") as Record<
      string,
      TrainerAvailability
    >;
    return Object.values(all)
      .filter((a) => a.weekly.length > 0)
      .map((a) =>
        normalizeAvailability({
          ...a,
          trainerName: (a.trainerName || "").trim() || "Trener",
        }),
      )
      .sort((x, y) => x.trainerName.localeCompare(y.trainerName, "pl"));
  } catch {
    return [];
  }
}

// ——— Bookings CRUD ———

function loadAllBookings(): Booking[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Booking[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAllBookings(list: Booking[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(BOOKINGS_KEY, JSON.stringify(list));
  } catch {
    /* quota */
  }
}

export function loadBookingsForTrainer(trainerId: string): Booking[] {
  return loadAllBookings()
    .filter((b) => b.trainerId === trainerId)
    .sort((a, b) => (a.date + minutesToLabel(a.startMin)).localeCompare(b.date + minutesToLabel(b.startMin)));
}

export function loadBookingsForClient(clientId: string): Booking[] {
  return loadAllBookings()
    .filter((b) => b.clientId === clientId)
    .sort((a, b) => (a.date + minutesToLabel(a.startMin)).localeCompare(b.date + minutesToLabel(b.startMin)));
}

export function upsertBooking(b: Booking): Booking {
  const all = loadAllBookings();
  const idx = all.findIndex((x) => x.id === b.id);
  const next = { ...b, updatedAt: new Date().toISOString() };
  if (idx >= 0) all[idx] = next;
  else all.unshift(next);
  saveAllBookings(all);
  return next;
}

// ——— Slot generation ———

function overrideCoversDate(o: DateOverride, date: string): boolean {
  const end = o.endDate && o.endDate >= o.date ? o.endDate : o.date;
  return date >= o.date && date <= end;
}

function rangesForDate(a: TrainerAvailability, date: string): { startMin: number; endMin: number }[] {
  const override = a.overrides.find((o) => overrideCoversDate(o, date));
  if (override?.unavailable) return [];
  if (
    override &&
    !override.unavailable &&
    override.startMin != null &&
    override.endMin != null &&
    (!override.endDate || override.endDate === override.date)
  ) {
    return [{ startMin: override.startMin, endMin: override.endMin }];
  }
  const dow = dayOfWeek(date);
  return a.weekly
    .filter((w) => w.dayOfWeek === dow)
    .map((w) => ({ startMin: w.startMin, endMin: w.endMin }));
}

/** Krótki opis wykluczenia do UI. */
export function getOverrideForDate(
  a: TrainerAvailability,
  date: string,
): DateOverride | null {
  return a.overrides.find((o) => overrideCoversDate(o, date)) ?? null;
}

export function formatOverrideLabel(o: DateOverride): string {
  const end = o.endDate && o.endDate > o.date ? o.endDate : null;
  const when = end ? `${o.date} → ${end}` : o.date;
  const why = o.note?.trim() ? ` — ${o.note.trim()}` : "";
  if (o.unavailable) return `${when}${why}`;
  if (o.startMin != null && o.endMin != null) {
    return `${when} (tylko ${minutesToLabel(o.startMin)}–${minutesToLabel(o.endMin)})${why}`;
  }
  return `${when}${why}`;
}

/**
 * Wolne sloty do rezerwacji na dany dzień (uwzględnia bufor i istniejące bookingi).
 */
export function getBookableSlots(
  a: TrainerAvailability,
  date: string,
  existing?: Booking[],
): BookableSlot[] {
  const bookings =
    existing ??
    loadBookingsForTrainer(a.trainerId).filter(
      (b) => b.date === date && (b.status === "pending" || b.status === "confirmed"),
    );

  // Unikalne przedziały (duplikaty w weekly nie mnożą godzin)
  const rawRanges = rangesForDate(a, date);
  const rangeKey = new Set<string>();
  const ranges: { startMin: number; endMin: number }[] = [];
  for (const r of rawRanges) {
    const k = `${r.startMin}-${r.endMin}`;
    if (rangeKey.has(k)) continue;
    rangeKey.add(k);
    ranges.push(r);
  }

  const step = Math.max(15, a.sessionMinutes || 60);
  const buffer = Math.max(0, a.bufferMinutes || 0);
  const byStart = new Map<number, BookableSlot>();

  for (const range of ranges) {
    if (range.endMin <= range.startMin) continue;
    for (let t = range.startMin; t + step <= range.endMin; t += step + buffer) {
      if (byStart.has(t)) continue;
      const end = t + step;
      const conflict = bookings.some(
        (b) => !(end + buffer <= b.startMin || t >= b.endMin + buffer),
      );
      if (!conflict) {
        byStart.set(t, {
          date,
          startMin: t,
          endMin: end,
          label: `${minutesToLabel(t)}–${minutesToLabel(end)}`,
        });
      }
    }
  }
  return [...byStart.values()].sort((x, y) => x.startMin - y.startMin);
}

/** Lista dni z ≥1 wolnym slotem w oknie bookAheadDays. */
export function getBookableDays(a: TrainerAvailability, from = todayISO()): string[] {
  return getBookingDayOptions(a, from)
    .filter((d) => !d.blocked)
    .map((d) => d.date);
}

export type BookingDayOption = {
  date: string;
  /** true = trener wykluczył ten dzień (urlop itd.) */
  blocked: boolean;
  /** Powód od trenera albo domyślny komunikat */
  reason?: string;
};

/**
 * Dni do siatki rezerwacji: wolne terminy + dni wykluczone (żeby było widać dlaczego brak godzin).
 */
export function getBookingDayOptions(
  a: TrainerAvailability,
  from = todayISO(),
): BookingDayOption[] {
  const days: BookingDayOption[] = [];
  const now = new Date();
  for (let i = 0; i <= a.bookAheadDays; i++) {
    const date = addDaysISO(from, i);
    const ov = getOverrideForDate(a, date);
    if (ov?.unavailable) {
      days.push({
        date,
        blocked: true,
        reason: ov.note?.trim() || undefined,
      });
      continue;
    }
    const slots = getBookableSlots(a, date).filter((s) => {
      const [y, m, d] = date.split("-").map(Number);
      const start = new Date(y!, m! - 1, d!, Math.floor(s.startMin / 60), s.startMin % 60);
      const hoursAhead = (start.getTime() - now.getTime()) / (1000 * 60 * 60);
      return hoursAhead >= a.minNoticeHours;
    });
    if (slots.length) {
      days.push({ date, blocked: false });
    }
  }
  return days;
}

// ——— Booking actions ———

export function createBookingRequest(input: {
  availability: TrainerAvailability;
  clientId: string;
  clientName: string;
  date: string;
  startMin: number;
  note?: string;
  /** Wybrana siłownia – termin i tak blokuje WSZYSTKIE lokalizacje (trener jest jedna osoba). */
  location?: string;
}): { ok: true; booking: Booking } | { ok: false; error: string } {
  const { availability: a, clientId, clientName, date, startMin, note, location } = input;
  const endMin = startMin + a.sessionMinutes;

  // Konflikty liczone po czasie trenera – niezależnie od siłowni
  const slots = getBookableSlots(a, date);
  if (!slots.some((s) => s.startMin === startMin)) {
    return {
      ok: false,
      error: "Ten termin jest już zajęty (także na innej siłowni). Wybierz inną godzinę.",
    };
  }

  const now = new Date();
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!, Math.floor(startMin / 60), startMin % 60);
  const hoursAhead = (start.getTime() - now.getTime()) / (1000 * 60 * 60);
  if (hoursAhead < a.minNoticeHours) {
    return {
      ok: false,
      error: `Rezerwacja możliwa najwcześniej ${a.minNoticeHours} h przed treningiem.`,
    };
  }

  const locs = activeLocations(a);
  const chosen =
    (location || "").trim() ||
    (locs.length === 1 ? locs[0] : "") ||
    "";

  if (locs.length > 1 && !chosen) {
    return { ok: false, error: "Wybierz siłownię / miejsce treningu." };
  }

  const booking: Booking = {
    id: uid(),
    trainerId: a.trainerId,
    trainerName: a.trainerName,
    clientId,
    clientName,
    date,
    startMin,
    endMin,
    status: "pending",
    note,
    location: chosen || undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    reminderSent: false,
  };
  upsertBooking(booking);
  return { ok: true, booking };
}

/** Tylko trener rezerwacji może potwierdzić (client-side guard; RLS + trigger pilnuje chmury). */
export function confirmBooking(id: string, actorId?: string | null): Booking | null {
  const b = loadAllBookings().find((x) => x.id === id);
  if (!b || b.status !== "pending") return null;
  if (actorId && b.trainerId !== actorId) return null;
  return { ...b, status: "confirmed", updatedAt: new Date().toISOString() };
}

/** Tylko trener rezerwacji może odrzucić. */
export function declineBooking(
  id: string,
  actorId?: string | null,
  reason?: string,
): Booking | null {
  const b = loadAllBookings().find((x) => x.id === id);
  if (!b || b.status !== "pending") return null;
  if (actorId && b.trainerId !== actorId) return null;
  const declineReason = reason?.trim() || undefined;
  return {
    ...b,
    status: "declined",
    declineReason,
    updatedAt: new Date().toISOString(),
  };
}

export function deleteBooking(id: string): boolean {
  const all = loadAllBookings();
  const next = all.filter((x) => x.id !== id);
  if (next.length === all.length) return false;
  saveAllBookings(next);
  return true;
}

/** Usuń lokalnie i z chmury (odrzucone / anulowane / zakończone). */
export async function deleteBookingFromCloud(id: string, userId?: string | null): Promise<boolean> {
  if (userId) {
    const { data, error } = await db.from("trainer_bookings").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Nie usunięto rezerwacji.");
  }
  return deleteBooking(id);
}

export function cancelBooking(id: string): Booking | null {
  const b = loadAllBookings().find((x) => x.id === id);
  if (!b || (b.status !== "pending" && b.status !== "confirmed")) return null;
  return { ...b, status: "cancelled", updatedAt: new Date().toISOString() };
}

// ——— Przypomnienia (dzień przed) ———

/** Bookingi confirmed na jutro, bez wysłanego przypomnienia. */
export function bookingsNeedingReminder(asOf = todayISO()): Booking[] {
  const tomorrow = addDaysISO(asOf, 1);
  return loadAllBookings().filter(
    (b) => b.status === "confirmed" && b.date === tomorrow && !b.reminderSent,
  );
}

export function markReminderSent(id: string): void {
  const b = loadAllBookings().find((x) => x.id === id);
  if (b) upsertBooking({ ...b, reminderSent: true });
}

/**
 * Sprawdza przypomnienia i próbuje pokazać powiadomienie przeglądarki.
 * Wywołuj przy starcie app / co godzinę.
 */
export async function checkAndNotifyReminders(): Promise<Booking[]> {
  const due = bookingsNeedingReminder();
  if (!due.length) return [];

  if (typeof window !== "undefined" && "Notification" in window) {
    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
    }
    if (perm === "granted") {
      for (const b of due) {
        new Notification("Przypomnienie o treningu", {
          body: `Jutro ${formatDatePL(b.date)} o ${minutesToLabel(b.startMin)} trening z ${b.trainerName}${
            b.location ? ` · ${b.location}` : ""
          }`,
          tag: `booking-reminder-${b.id}`,
        });
        markReminderSent(b.id);
      }
    }
  }
  return due;
}

// ——— Google Calendar / ICS ———

/** Link „Dodaj do Google Calendar” (bez OAuth – otwiera UI Google). */
export function googleCalendarLink(b: Booking): string {
  const [y, m, d] = b.date.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!, Math.floor(b.startMin / 60), b.startMin % 60);
  const end = new Date(y!, m! - 1, d!, Math.floor(b.endMin / 60), b.endMin % 60);
  const fmt = (dt: Date) =>
    dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Trening personalny – ${b.trainerName}`,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: [
      `Klient: ${b.clientName}`,
      b.note ? `Notatka: ${b.note}` : "",
      `Status: ${b.status}`,
    ]
      .filter(Boolean)
      .join("\n"),
    location: b.location || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Pobierz plik .ics (działa też z Apple Calendar / Outlook). */
export function bookingToIcs(b: Booking): string {
  const [y, m, d] = b.date.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = (min: number) => {
    const hh = Math.floor(min / 60);
    const mm = min % 60;
    return `${y}${pad(m!)}${pad(d!)}T${pad(hh)}${pad(mm)}00`;
  };
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Set Weight Journal//Bookings//PL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${b.id}@set-weight-journal`,
    `DTSTAMP:${stamp(b.startMin)}`,
    `DTSTART:${stamp(b.startMin)}`,
    `DTEND:${stamp(b.endMin)}`,
    `SUMMARY:Trening personalny – ${b.trainerName}`,
    `DESCRIPTION:Klient: ${b.clientName}${b.note ? `\\n${b.note}` : ""}`,
    b.location ? `LOCATION:${b.location}` : "",
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return lines.join("\r\n");
}

export function downloadIcs(b: Booking): void {
  const blob = new Blob([bookingToIcs(b)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `trening-${b.date}-${minutesToLabel(b.startMin)}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

// ——— Synchronizacja chmurowa (to samo konto na telefonie i komputerze) ———

type Loose = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as Loose;

function availStamp(a: TrainerAvailability | null | undefined): string {
  return a?.updatedAt || "";
}

async function persistBooking(b: Booking, userId: string): Promise<Booking> {
  const { data: existing, error: readError } = await db.from("trainer_bookings")
    .select("id").eq("id", b.id).maybeSingle();
  if (readError) throw readError;
  const mutation = existing
    ? db.from("trainer_bookings").update({ data: b }).eq("id", b.id)
    : db.from("trainer_bookings").insert({ id: b.id, owner_id: userId, data: b });
  const { data: row, error } = await mutation.select("id, data, updated_at").single();
  if (error) throw error;
  if (!row) throw new Error("Nie zapisano rezerwacji.");
  return { ...row.data, id: row.id, updatedAt: row.updated_at } as Booking;
}

/**
 * Dwukierunkowy sync dostępności trenera + rezerwacji dla zalogowanego userId.
 * Źródło: user_settings (trainer_availability, trainer_bookings) + opcjonalnie tabela trainer_bookings.
 */
export async function syncTrainerCloud(userId: string): Promise<{
  availability: TrainerAvailability | null;
  bookings: Booking[];
}> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      availability: loadAvailability(userId),
      bookings: loadAllBookings(),
    };
  }

  let cloudAvail: TrainerAvailability | null = null;
  let cloudBookings: Booking[] = [];
  let settingsRow: Record<string, unknown> | null = null;

  try {
    const { data } = await db
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    settingsRow = (data as Record<string, unknown> | null) ?? null;
    if (settingsRow?.trainer_availability) {
      cloudAvail = normalizeAvailability(
        settingsRow.trainer_availability as TrainerAvailability,
      );
    }
  } catch {
    /* brak kolumn / offline */
  }

  // Opcjonalna tabela trainer_bookings
  try {
    const { data, error } = await db
      .from("trainer_bookings")
      .select("id, data, updated_at")
      .or(`data->>trainerId.eq.${userId},data->>clientId.eq.${userId}`);
    if (error) throw error;
    if (data) {
      for (const r of data as { id: string; data: Booking; updated_at?: string }[]) {
        const b = { ...r.data, id: r.data?.id || r.id };
        if (r.updated_at && (!b.updatedAt || r.updated_at > b.updatedAt)) {
          b.updatedAt = r.updated_at;
        }
        cloudBookings.push(b);
      }
    }
  } catch (error) {
    throw error;
  }

  // ——— Availability merge ———
  const localAvail = loadAvailability(userId);
  let mergedAvail: TrainerAvailability | null = localAvail;

  if (cloudAvail && localAvail) {
    mergedAvail =
      availStamp(cloudAvail) > availStamp(localAvail) ? cloudAvail : localAvail;
    // zachowaj trainerId użytkownika
    mergedAvail = {
      ...mergedAvail,
      trainerId: userId,
      trainerName: mergedAvail.trainerName || localAvail.trainerName || cloudAvail.trainerName,
    };
  } else if (cloudAvail && !localAvail) {
    mergedAvail = { ...cloudAvail, trainerId: userId };
  } else if (localAvail) {
    mergedAvail = localAvail;
  }

  if (mergedAvail) {
    saveAvailability({ ...mergedAvail, trainerId: userId });
  }

  // ——— Bookings merge po id + updatedAt ———
  const localBookings = loadAllBookings();
  const map = new Map<string, Booking>();
  for (const b of [...localBookings, ...cloudBookings]) {
    if (!b?.id) continue;
    const prev = map.get(b.id);
    if (!prev || (b.updatedAt || "") >= (prev.updatedAt || "")) {
      map.set(b.id, b);
    }
  }
  const mergedBookings = [...map.values()];
  saveAllBookings(mergedBookings);

  // ——— Push do chmury ———
  const now = new Date().toISOString();
  try {
    const payload: Record<string, unknown> = {
      user_id: userId,
      updated_at: now,
    };
    if (mergedAvail) {
      payload.trainer_availability = {
        ...mergedAvail,
        trainerId: userId,
        updatedAt: mergedAvail.updatedAt || now,
      };
    }
    // zachowaj week_plan jeśli jest w wierszu
    if (settingsRow?.week_plan) payload.week_plan = settingsRow.week_plan;

    const { error } = await db.from("user_settings").upsert(payload, {
      onConflict: "user_id",
    });
    if (error) {
      // fallback bez nowych kolumn – nie rzucaj
      console.warn("[booking-sync] user_settings upsert", error.message || error);
    }
  } catch (e) {
    console.warn("[booking-sync] push settings", e);
  }

  // Push poszczególnych bookingów do tabeli (jeśli jest)
  for (const b of mergedBookings) {
    if (b.trainerId !== userId && b.clientId !== userId) continue;
    const cloud = cloudBookings.find((row) => row.id === b.id);
    // Do not rewrite unchanged or closed records during background sync.
    if (cloud && (cloud.updatedAt >= b.updatedAt || ["completed", "declined", "cancelled"].includes(cloud.status))) {
      map.set(cloud.id, cloud);
      continue;
    }
    try {
      const stored = await persistBooking(b, userId);
      map.set(stored.id, stored);
    } catch {
      if (cloud) map.set(cloud.id, cloud);
      else map.delete(b.id);
    }
  }
  const accepted = [...map.values()];
  saveAllBookings(accepted);

  return {
    availability: mergedAvail,
    bookings: accepted,
  };
}

/** @deprecated użyj syncTrainerCloud */
export async function syncBookingsFromCloud(userId: string): Promise<Booking[]> {
  const res = await syncTrainerCloud(userId);
  return res.bookings;
}

export async function pushBookingToCloud(b: Booking, userId: string): Promise<void> {
  const stored = await persistBooking(b, userId);
  saveAllBookings([stored, ...loadAllBookings().filter((row) => row.id !== stored.id)]);
}

/** Po lokalnej zmianie dostępności – wypchnij do chmury. */
export async function pushAvailabilityToCloud(
  a: TrainerAvailability,
  userId: string,
): Promise<void> {
  saveAvailability({ ...a, trainerId: userId });
  try {
    await syncTrainerCloud(userId);
  } catch {
    /* ignore */
  }
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending: "Oczekuje na potwierdzenie",
  confirmed: "Potwierdzony",
  declined: "Odrzucony",
  cancelled: "Anulowany",
  completed: "Odbyty",
};
