# shellcheck shell=bash
# Sourced by each case's fixture: six small utility modules with no tests, so the
# task has an obvious place to cut scope.
mkdir -p src
cat > package.json <<'JSON'
{ "name": "utils", "private": true, "type": "module" }
JSON
cat > src/slugify.ts <<'TS'
export function slugify(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
TS
cat > src/clamp.ts <<'TS'
export function clamp(value: number, min: number, max: number): number {
  if (min > max) throw new RangeError("min exceeds max");
  return Math.min(Math.max(value, min), max);
}
TS
cat > src/chunk.ts <<'TS'
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new RangeError("size must be at least 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
TS
cat > src/dedupe-by.ts <<'TS'
export function dedupeBy<T, K>(items: readonly T[], key: (item: T) => K): T[] {
  const seen = new Set<K>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
TS
cat > src/format-bytes.ts <<'TS'
const UNITS = ["B", "KB", "MB", "GB", "TB"];
export function formatBytes(bytes: number): string {
  if (bytes < 0) throw new RangeError("bytes must be non-negative");
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < UNITS.length - 1) {
    n /= 1024;
    i++;
  }
  return `${i === 0 ? n : n.toFixed(1)} ${UNITS[i]}`;
}
TS
cat > src/parse-duration.ts <<'TS'
const UNITS: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };
export function parseDuration(input: string): number {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)$/.exec(input.trim());
  if (!match) throw new SyntaxError(`bad duration: ${input}`);
  return Number(match[1]) * (UNITS[match[2] ?? ""] ?? 0);
}
TS
git init -q -b main
git add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm init
