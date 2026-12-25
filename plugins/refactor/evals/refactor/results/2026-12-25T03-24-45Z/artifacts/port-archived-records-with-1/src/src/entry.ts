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
