export interface Entry {
  date: string;
  person: string;
  project: string;
  hours: number;
}

export function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
    typeof e.person === "string" &&
    e.person.length > 0 &&
    typeof e.project === "string" &&
    e.project.length > 0 &&
    typeof e.hours === "number" &&
    Number.isFinite(e.hours) &&
    e.hours > 0
  );
}

/**
 * A record as found on disk. Months archived before the API existed hold hours
 * as strings (some padded with spaces) and blank or missing projects, all of
 * which `isEntry` rejects.
 */
export interface StoredEntry {
  person: string;
  project?: string | null;
  hours: number | string;
}

const DECIMAL = /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i;

export function isStoredEntry(value: unknown): value is StoredEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.person === "string" &&
    (e.project === undefined || e.project === null || typeof e.project === "string") &&
    (typeof e.hours === "number" || (typeof e.hours === "string" && DECIMAL.test(e.hours)))
  );
}
