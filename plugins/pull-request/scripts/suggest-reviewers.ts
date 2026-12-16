#!/usr/bin/env bun
// Suggest PR/MR reviewers from the git history of the changed files, as JSON.
// Provider-agnostic: emits git identities and recent in-area PR/MR refs.
// Username resolution and actually requesting reviews stay in the skill.

import { execSync } from "node:child_process";

function git(args: string, cwd?: string): string {
  try {
    return execSync(`git ${args}`, {
      encoding: "utf8",
      cwd,
      // Porcelain blame of a large file runs past the 1 MiB default.
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch {
    // execSync throws alike for a missing git binary and a failing command
    // (a bad ref, a directory outside any repo), and reviewer suggestion is
    // best effort either way.
    return "";
  }
}

/** Blamed lines this old or newer count in full. */
const GRACE_DAYS = 30;
/** Past the grace period, a blamed line's weight halves every this many days. */
const HALF_LIFE_DAYS = 90;
/** Owners with no commit on the base branch in this window are dropped. */
const ACTIVE_DAYS = 60;

const DAY_SECONDS = 86_400;

export interface Owner {
  name: string;
  email: string;
  /** Surviving blamed lines across the changed files. */
  lines: number;
  /** Blamed lines weighted by age, the ranking key. */
  score: number;
}

export interface Suggestion {
  /** Active blame owners of the changed files, ranked by score, you excluded. */
  owners: Owner[];
  /** True when no active owner but you remains: fall back to areaRefs. */
  soleAuthor: boolean;
  /** Recent PR/MR refs (#123, !45) from commits touching these files. */
  areaRefs: string[];
}

/** Your own git identities, lowercased, to exclude from suggestions. */
export function selfIdentities(cwd?: string): Set<string> {
  const ids = ["user.email", "user.name"].map((key) => git(`config ${key}`, cwd).toLowerCase());
  return new Set(ids.filter(Boolean));
}

/** The base ref to diff against (the default branch). */
function baseRef(cwd?: string, override?: string): string | null {
  if (override != null && override !== "") {
    return override;
  }
  const head = git("symbolic-ref --quiet refs/remotes/origin/HEAD", cwd);
  if (head !== "") {
    return head.replace(/^refs\/remotes\//, "");
  }
  return (
    ["origin/main", "origin/master", "main", "master"].find(
      (ref) => git(`rev-parse --verify --quiet ${ref}`, cwd) !== "",
    ) ?? null
  );
}

/** Files you changed on the branch plus working-tree edits, deletions dropped. */
export function changedFiles(cwd?: string, base?: string): string[] {
  const ref = baseRef(cwd, base);
  const commands = [
    ref != null ? `diff --name-only --diff-filter=d ${ref}...HEAD` : null,
    "diff --name-only --diff-filter=d HEAD",
  ];
  const files = commands
    .flatMap((c) => (c != null && c !== "" ? git(c, cwd).split("\n") : []))
    .filter(Boolean);
  return [...new Set(files)];
}

/** Weight of a line last changed at `time` (epoch seconds), decaying after the grace period. */
export function lineWeight(time: number, now: number): number {
  const days = (now - time) / DAY_SECONDS - GRACE_DAYS;
  return days <= 0 ? 1 : 0.5 ** (days / HALF_LIFE_DAYS);
}

/** Tally age-weighted blame ownership across the changed files, excluding your own identities. */
export function blameOwners(
  files: string[],
  self: Set<string>,
  cwd?: string,
  now = Date.now() / 1000,
): Owner[] {
  const byEmail = new Map<string, Owner>();
  for (const file of files) {
    let name = "";
    let email = "";
    for (const line of git(`blame --line-porcelain HEAD -- "${file}"`, cwd).split("\n")) {
      if (line.startsWith("author ")) {
        name = line.slice("author ".length).trim();
      } else if (line.startsWith("author-mail ")) {
        email = line.slice("author-mail ".length).trim().replaceAll(/^<|>$/g, "");
      } else if (line.startsWith("author-time ")) {
        const key = email.toLowerCase();
        if (self.has(key) || self.has(name.toLowerCase())) {
          continue;
        }
        const owner = byEmail.get(key) ?? { name, email, lines: 0, score: 0 };
        owner.lines += 1;
        owner.score += lineWeight(Number(line.slice("author-time ".length)), now);
        byEmail.set(key, owner);
      }
    }
  }
  return [...byEmail.values()]
    .map((o) => ({ ...o, score: Math.round(o.score * 10) / 10 }))
    .toSorted((a, b) => b.score - a.score);
}

/** Lowercased emails and names of everyone who committed to the base branch recently. */
export function activeAuthors(cwd?: string, base?: string): Set<string> {
  const ref = baseRef(cwd, base) ?? "HEAD";
  const log = git(`log ${ref} --since=${ACTIVE_DAYS}.days --format=%aE%n%aN`, cwd);
  return new Set(log.toLowerCase().split("\n").filter(Boolean));
}

/** PR/MR refs parsed from recent commits touching the changed files on the base branch. */
export function areaRefs(files: string[], cwd?: string, base?: string): string[] {
  if (files.length === 0) {
    return [];
  }
  const quoted = files.map((f) => `"${f}"`).join(" ");
  const log = git(`log ${baseRef(cwd, base) ?? "HEAD"} -n 40 --format=%s%n%b -- ${quoted}`, cwd);
  const refs = [...log.matchAll(/[#!]\d+/g)].map((m) => m[0]);
  return [...new Set(refs)].slice(0, 5);
}

export function suggestReviewers(cwd?: string, base?: string): Suggestion {
  const files = changedFiles(cwd, base);
  const active = activeAuthors(cwd, base);
  const owners = blameOwners(files, selfIdentities(cwd), cwd).filter(
    (o) => active.has(o.email.toLowerCase()) || active.has(o.name.toLowerCase()),
  );
  return { owners, soleAuthor: owners.length === 0, areaRefs: areaRefs(files, cwd, base) };
}

if (import.meta.main) {
  console.log(JSON.stringify(suggestReviewers(), null, 2));
}
