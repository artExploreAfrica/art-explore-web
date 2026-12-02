// Shared between InstitutionsPage.tsx (direct create/edit) and
// SubmitInstitutionPage.tsx (submit-for-approval create/edit) — kept in one
// place so the two forms can't quietly drift apart on field shape/behaviour.

// Enum values come straight from prisma/schema.prisma. Sending anything else
// is rejected by z.nativeEnum() with "Invalid enum value".
export type InstitutionType =
  | "ART_GALLERY"
  | "MUSEUM"
  | "HUB_INSTITUTION"
  | "NOMADIC_SPACE"
  | "ART_FESTIVAL"
  | "RESIDENCY";
export type InstitutionSubType =
  | "ART_GALLERY"
  | "MUSEUM"
  | "INSTITUTE"
  | "FOUNDATION"
  | "STUDIO"
  | "CULTURAL_SPACE"
  | "ONLINE"
  | "ART_FESTIVAL";
export type AreaEnum = "ISLAND" | "MAINLAND" | "OTHER";

/** InstitutionSubType from prisma/schema.prisma — a finer kind within the type. */
export const INSTITUTION_SUBTYPES: InstitutionSubType[] = [
  "ART_GALLERY",
  "MUSEUM",
  "INSTITUTE",
  "FOUNDATION",
  "STUDIO",
  "CULTURAL_SPACE",
  "ONLINE",
  "ART_FESTIVAL",
];

/** "Art Hub/Institution · Studio" — the sub-type is left out when it just repeats the type. */
export function formatTypeWithSubType(type?: string | null, subType?: string | null): string {
  if (!type) return "—";
  const main = formatInstitutionType(type);
  return subType && subType !== type ? `${main} · ${formatInstitutionType(subType)}` : main;
}

export const INSTITUTION_TYPES: InstitutionType[] = [
  "ART_GALLERY",
  "MUSEUM",
  "HUB_INSTITUTION",
  "NOMADIC_SPACE",
  "ART_FESTIVAL",
  "RESIDENCY",
];
export const AREAS: AreaEnum[] = ["ISLAND", "MAINLAND", "OTHER"];

/**
 * Types with no fixed venue (mirrors NO_FIXED_VENUE_TYPES in the backend
 * validator). For these, address and coordinates may be left blank; the place
 * is then simply left off the map.
 */
export const NO_FIXED_VENUE_TYPES: ReadonlySet<InstitutionType> = new Set<InstitutionType>([
  "NOMADIC_SPACE",
  "ART_FESTIVAL",
]);

export const needsLocation = (type: InstitutionType): boolean => !NO_FIXED_VENUE_TYPES.has(type);

/** Types whose display name isn't just the title-cased enum. */
const INSTITUTION_TYPE_LABELS: Partial<Record<InstitutionType, string>> = {
  HUB_INSTITUTION: "Art Hub/Institution",
};

/** Human-readable label for a type — used anywhere a badge or list shows it,
 * instead of every call site re-deriving it from the raw enum string. */
export function formatInstitutionType(type: string): string {
  const label = INSTITUTION_TYPE_LABELS[type as InstitutionType];
  if (label) return label;
  return type
    .toLowerCase()
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

/** Mirrors MAX_IMAGE_BYTES in src/middleware/upload.ts — keep the two in step. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Reject oversized or non-image files here rather than via a 413 round-trip. */
export function imageFileError(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return `"${file.name}" is not an image (${file.type || "unknown type"}).`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return (
      `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is ` +
      `${MAX_IMAGE_BYTES / 1024 / 1024} MB.`
    );
  }
  return null;
}

/**
 * Opening hours, keyed by JavaScript day index so the client can index it with
 * `Date.prototype.getDay()`. `null` for a day means closed. A day that is
 * absent entirely means "not recorded", which is not the same thing.
 *
 * The backend schema is `.strict()` — only keys "0".."6" are accepted, and each
 * time must match /^([01]\d|2[0-3]):[0-5]\d$/. The old freeform
 * `{ "mon": "9am-5pm" }` shape is rejected outright; that unparseable format is
 * what made the public "Open Now" filter inert.
 */
export type DayHours = { open: string; close: string } | null;
export type OpeningHours = Partial<Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", DayHours>>;

export const DAYS: { key: "0" | "1" | "2" | "3" | "4" | "5" | "6"; label: string }[] = [
  { key: "1", label: "Monday" },
  { key: "2", label: "Tuesday" },
  { key: "3", label: "Wednesday" },
  { key: "4", label: "Thursday" },
  { key: "5", label: "Friday" },
  { key: "6", label: "Saturday" },
  { key: "0", label: "Sunday" },
];

/** One row of the opening-hours editor. `recorded: false` omits the day entirely. */
export interface DayRow {
  recorded: boolean;
  closed: boolean;
  open: string;
  close: string;
}

export const emptyDayRow = (): DayRow => ({
  recorded: false,
  closed: false,
  open: "10:00",
  close: "18:00",
});

export const emptyHours = (): Record<string, DayRow> =>
  Object.fromEntries(DAYS.map((d) => [d.key, emptyDayRow()]));

/**
 * Editor rows → the API's day-indexed shape.
 *
 * Only days marked "recorded" are sent. Returns null when nothing is recorded,
 * so the key is omitted rather than sent as `{}` — on create the service writes
 * `openingHours ?? JsonNull`, and an empty object would claim we know the hours
 * are empty when we simply have not been told them.
 */
export function hoursToApi(hours: Record<string, DayRow>): OpeningHours | null {
  const out: OpeningHours = {};
  let any = false;

  for (const { key } of DAYS) {
    const row = hours[key];
    if (!row?.recorded) continue;
    any = true;
    out[key] = row.closed ? null : { open: row.open, close: row.close };
  }

  return any ? out : null;
}

/** Read-only rendering of a stored openingHours JSON blob — no editor state involved. */
export function formatOpeningHours(openingHours: OpeningHours | null | undefined): { label: string; value: string }[] {
  if (!openingHours || typeof openingHours !== "object") return [];
  return DAYS.filter(({ key }) => key in openingHours).map(({ key, label }) => {
    const day = openingHours[key];
    return { label, value: day ? `${day.open} – ${day.close}` : "Closed" };
  });
}

/** Stored value → editor rows. */
export function hoursFromApi(value: OpeningHours | null | undefined): Record<string, DayRow> {
  const rows = emptyHours();
  if (!value || typeof value !== "object") return rows;

  for (const { key } of DAYS) {
    if (!(key in value)) continue;
    const day = value[key];
    rows[key] = day
      ? { recorded: true, closed: false, open: day.open, close: day.close }
      : { recorded: true, closed: true, open: "10:00", close: "18:00" };
  }
  return rows;
}

/**
 * Accepts a coordinate pair pasted straight out of Google Maps and splits it.
 * Handles "6.4638, 3.4342", "6.4638,3.4342" and "6.4638 3.4342". Returns null
 * when it cannot parse cleanly rather than guessing — a silently wrong pin is
 * worse than an unchanged field.
 */
export function parseGeocode(input: string): { lat: string; lng: string } | null {
  const parts = input.trim().split(/[,\s]+/).filter(Boolean);
  if (parts.length !== 2) return null;

  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  return { lat: String(lat), lng: String(lng) };
}

/** Mirrors prisma/schema.prisma `model Tag`. */
export interface Tag {
  id: string;
  name: string;
  label: string;
  /** Not shown or edited any more; kept because the API still returns it. */
  category?: string;
}

/** Mirrors prisma/schema.prisma `model SubCategory`. */
export interface SubCategory {
  id: string;
  name: string;
  type: InstitutionType;
  description?: string;
}
