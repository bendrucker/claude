import { createHash } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { isMemoryPath, isPlanPath, isScratchPath } from "../detection/paths";
import { isLinted } from "../detection/vale";
import { addedLines } from "./edit-scope";
import type { EditScope, Hunk } from "./edit-scope";

/** Files above this size are never snapshotted or linted. */
const MAX_BYTES = 1024 * 1024;
/** The most commits one Bash call may add for the hook to lint what they touched. */
const MAX_FOLLOWED_COMMITS = 3;

const Entry = z.object({ size: z.number(), mtimeMs: z.number() });
const Manifest = z.object({
  head: z.string().nullable(),
  files: z.record(z.string(), Entry),
});
type Manifest = z.infer<typeof Manifest>;

export type Lints = (absolutePath: string) => Promise<boolean>;

/** The files the hook lints for a session in `cwd`: what Vale lints, less scratch, plan, and memory files. */
export function lintTargets(cwd: string): Lints {
  return async (path) =>
    !isScratchPath(path, cwd) && !isPlanPath(path) && !isMemoryPath(path) && (await isLinted(path));
}

export interface ChangedFile extends EditScope {
  path: string;
}

export type Detection =
  | { status: "changed"; files: ChangedFile[] }
  | { status: "no-repo" | "no-snapshot" | "head-reset" };

async function git(cwd: string, args: string[]): Promise<{ code: number; stdout: string }> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "ignore" });
  const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  return { code, stdout };
}

interface Worktree {
  root: string;
  /** Null on an unborn branch. */
  head: string | null;
  /** Repo-relative paths of modified, added, and untracked files that still exist, gitignored files left out. */
  dirty: string[];
}

const STATUS_ARGS = [
  "status",
  "--porcelain=v2",
  "-z",
  "--branch",
  "--untracked-files=all",
  "--no-renames",
];

/** Space-separated fields before the path in a porcelain v2 ordinary (`1`) or unmerged (`u`) entry. */
const FIELDS_BEFORE_PATH: Record<string, number> = { "1": 8, u: 10 };

function dirtyPath(entry: string): string | null {
  if (entry.startsWith("? ")) {
    return entry.slice(2);
  }
  const fields = FIELDS_BEFORE_PATH[entry[0] ?? ""];
  if (fields === undefined) {
    return null;
  }
  const parts = entry.split(" ");
  return parts[1]?.includes("D") ? null : parts.slice(fields).join(" ");
}

export function parseStatus(stdout: string): Pick<Worktree, "head" | "dirty"> {
  let head: string | null = null;
  const dirty: string[] = [];
  for (const entry of stdout.split("\0")) {
    if (entry.startsWith("# branch.oid ")) {
      const oid = entry.slice("# branch.oid ".length);
      head = oid === "(initial)" ? null : oid;
      continue;
    }
    const path = dirtyPath(entry);
    if (path !== null) {
      dirty.push(path);
    }
  }
  return { head, dirty };
}

/** The repo holding `cwd`, its HEAD, and its dirty files, from two concurrent git calls. */
export async function worktreeOf(cwd: string): Promise<Worktree | null> {
  if (cwd === "") {
    return null;
  }
  const results = await Promise.all([
    git(cwd, ["rev-parse", "--show-toplevel"]),
    git(cwd, STATUS_ARGS),
  ]).catch(() => null);
  if (results === null) {
    return null;
  }
  const [toplevel, status] = results;
  if (toplevel.code !== 0 || status.code !== 0) {
    return null;
  }
  return { root: toplevel.stdout.trim(), ...parseStatus(status.stdout) };
}

function sha16(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
}

function stateDir(sessionId: string, root: string): string {
  const safe = sessionId.replaceAll(/[^\w-]/g, "");
  return join(process.env.TMPDIR ?? tmpdir(), `writing-hooks-${safe}`, sha16(root));
}

function copyPath(dir: string, relative: string): string {
  return join(dir, "files", sha16(relative));
}

async function statOf(path: string): Promise<z.infer<typeof Entry> | null> {
  const info = await Bun.file(path)
    .stat()
    .catch(() => null);
  if (info === null || !info.isFile() || info.size > MAX_BYTES) {
    return null;
  }
  return { size: info.size, mtimeMs: info.mtimeMs };
}

async function readManifest(dir: string): Promise<Manifest | null> {
  const file = Bun.file(join(dir, "manifest.json"));
  if (!(await file.exists())) {
    return null;
  }
  return Manifest.safeParse(await file.json().catch(() => null)).data ?? null;
}

/** Record HEAD and copy each dirty file Vale lints, which gives the next detection its baseline. */
export async function snapshot(sessionId: string, cwd: string, lints: Lints): Promise<boolean> {
  const worktree = await worktreeOf(cwd);
  if (worktree === null) {
    return false;
  }
  const { root } = worktree;
  const dir = stateDir(sessionId, root);
  const previous = (await readManifest(dir))?.files ?? {};
  const files: Manifest["files"] = {};
  await mkdir(join(dir, "files"), { recursive: true });
  await Promise.all(
    worktree.dirty.map(async (relative) => {
      const absolute = join(root, relative);
      if (!(await lints(absolute))) {
        return;
      }
      const entry = await statOf(absolute);
      if (entry === null) {
        return;
      }
      const known = previous[relative];
      const unchanged = known?.size === entry.size && known.mtimeMs === entry.mtimeMs;
      if (!unchanged || !(await Bun.file(copyPath(dir, relative)).exists())) {
        await Bun.write(copyPath(dir, relative), Bun.file(absolute));
      }
      files[relative] = entry;
    }),
  );
  const manifest: Manifest = { head: worktree.head, files };
  await Bun.write(join(dir, "manifest.json"), JSON.stringify(manifest));
  return true;
}

// HEAD moved by at most a few new non-merge commits on top of the old one: commits this call made.
async function followedCommits(root: string, from: string, to: string): Promise<boolean> {
  const ancestor = await git(root, ["merge-base", "--is-ancestor", from, to]);
  if (ancestor.code !== 0) {
    return false;
  }
  const merges = await git(root, ["rev-list", "--merges", `${from}..${to}`]);
  if (merges.stdout.trim() !== "") {
    return false;
  }
  const count = await git(root, ["rev-list", "--count", `${from}..${to}`]);
  return Number(count.stdout.trim()) <= MAX_FOLLOWED_COMMITS;
}

async function committedText(root: string, head: string | null, relative: string): Promise<string> {
  if (head === null) {
    return "";
  }
  const { code, stdout } = await git(root, ["show", `${head}:${relative}`]);
  return code === 0 ? stdout : "";
}

const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** The hunks of a unified diff, as `structuredPatch` shapes them. */
export function hunksOf(diff: string): Hunk[] {
  const hunks: Hunk[] = [];
  for (const line of diff.split("\n")) {
    const header = HUNK_HEADER.exec(line);
    if (header) {
      hunks.push({ newStart: Number(header[1]), lines: [] });
    } else if (/^[ +-]/.test(line) && !line.startsWith("+++") && !line.startsWith("---")) {
      hunks.at(-1)?.lines.push(line);
    }
  }
  return hunks;
}

async function scopeOf(dir: string, absolute: string, baseline: string): Promise<EditScope | null> {
  const current = await Bun.file(absolute).text();
  if (current === baseline) {
    return null;
  }
  const before = join(dir, "baseline", sha16(absolute));
  await Bun.write(before, baseline);
  const { stdout } = await git(dir, ["diff", "--no-index", "--no-color", "-U0", before, absolute]);
  await rm(before, { force: true });
  return { original: baseline, added: addedLines(hunksOf(stdout)) };
}

/** Files Vale lints whose content changed since the last snapshot, each with its content before and the lines added. */
export async function detectChanges(
  sessionId: string,
  cwd: string,
  lints: Lints,
): Promise<Detection> {
  const worktree = await worktreeOf(cwd);
  if (worktree === null) {
    return { status: "no-repo" };
  }
  const { root, head, dirty } = worktree;
  const dir = stateDir(sessionId, root);
  const manifest = await readManifest(dir);
  if (manifest === null) {
    return { status: "no-snapshot" };
  }

  const candidates = new Set<string>();
  if (head !== manifest.head) {
    if (manifest.head === null || head === null) {
      return { status: "head-reset" };
    }
    if (!(await followedCommits(root, manifest.head, head))) {
      return { status: "head-reset" };
    }
    const { stdout } = await git(root, ["diff", "--name-only", "-z", manifest.head, head]);
    for (const relative of stdout.split("\0")) {
      if (relative !== "") {
        candidates.add(relative);
      }
    }
  }

  const entries = await Promise.all(dirty.map((relative) => statOf(join(root, relative))));
  for (const [index, relative] of dirty.entries()) {
    const known = manifest.files[relative];
    const entry = entries[index];
    if (known?.size !== entry?.size || known?.mtimeMs !== entry?.mtimeMs) {
      candidates.add(relative);
    }
  }

  const scoped = await Promise.all(
    [...candidates].toSorted().map(async (relative): Promise<ChangedFile | null> => {
      const absolute = join(root, relative);
      if ((await statOf(absolute)) === null || !(await lints(absolute))) {
        return null;
      }
      const baseline =
        manifest.files[relative] === undefined
          ? await committedText(root, manifest.head, relative)
          : await Bun.file(copyPath(dir, relative)).text();
      const scope = await scopeOf(dir, absolute, baseline);
      return scope === null
        ? null
        : { path: absolute, original: scope.original, added: scope.added };
    }),
  );
  const files = scoped.filter((file) => file !== null);
  return { status: "changed", files };
}
