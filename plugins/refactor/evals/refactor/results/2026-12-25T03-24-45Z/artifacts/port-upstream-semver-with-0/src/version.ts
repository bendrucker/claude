import { parse as parseSemVer } from "semver";

export interface Version { major: number; minor: number; patch: number; pre?: string }

// Which tags count as versions. Unlike SemVer, this allows leading zeros and any
// suffix after "-", and rejects "+build" without a "-".
const TAG = /^v?(\d+\.\d+\.\d+)(?:-(.+))?$/;

function read(text: string) {
  const m = TAG.exec(text.trim());
  const core = m && parseSemVer(m[1], { loose: true });
  return core ? { core, pre: m[2] } : null;
}

export function parse(text: string): Version | null {
  const v = read(text);
  if (!v) return null;
  const { major, minor, patch } = v.core;
  return { major, minor, patch, pre: v.pre };
}

export function compare(a: string, b: string): number {
  const x = read(a);
  const y = read(b);
  if (!x || !y) throw new Error(`bad version: ${!x ? a : b}`);
  // Suffixes sort as text, with no suffix first. This is not SemVer precedence.
  return x.core.compare(y.core) || (x.pre ?? "").localeCompare(y.pre ?? "");
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
