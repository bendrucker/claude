import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";
import { merge, parseLcov } from "./lcov";
import type { FileCoverage } from "./lcov";

export const repoRoot = join(import.meta.dirname, "..", "..");

// Normalize an input path to a repo-relative POSIX path so scope matching is
// stable whether the caller passes an absolute or relative path.
function toRepoRelative(file: string): string {
  const abs = isAbsolute(file) ? file : join(process.cwd(), file);
  return relative(repoRoot, abs);
}

function hasTests(dir: string): boolean {
  try {
    return readdirSync(dir).some((entry) => entry.endsWith(".test.ts"));
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") {
      throw error;
    }
    return false;
  }
}

function nearestTestDir(relFile: string): string {
  let dir = dirname(relFile);
  while (dir !== "" && dir !== "." && dir !== "..") {
    if (hasTests(join(repoRoot, dir))) {
      return `./${dir}`;
    }
    dir = dirname(dir);
  }
  return "./";
}

// Map a source file to the test scope that exercises it. Each plugin and package
// is a self-contained scope; `.claude` and `user` are their own roots.
export function resolveScope(file: string): string {
  const rel = toRepoRelative(file);

  const plugin = rel.match(/^(plugins\/[^/]+)\//);
  if (plugin) {
    return `${plugin[1]}/`;
  }

  const pkg = rel.match(/^(packages\/[^/]+)\//);
  if (pkg) {
    return `${pkg[1]}/`;
  }

  if (rel.startsWith(".claude/")) {
    return "./.claude";
  }
  if (rel.startsWith("user/")) {
    return "./user";
  }

  return nearestTestDir(rel);
}

export function resolveScopes(files: string[]): string[] {
  return [...new Set(files.map(resolveScope))];
}

async function readLcov(coverageDir: string): Promise<FileCoverage[]> {
  const lcov = Bun.file(join(coverageDir, "lcov.info"));
  if (!(await lcov.exists())) {
    return [];
  }
  return parseLcov(await lcov.text());
}

function runScope(scope: string): Promise<FileCoverage[]> {
  const coverageDir = mkdtempSync(join(tmpdir(), "cov-"));
  // oxlint-disable-next-line promise/avoid-new -- child_process's close/error pair is callback-based, so this wraps it in a promise.
  return new Promise((resolve, reject) => {
    const child = spawn("bun", ["test", "--coverage", `--coverage-dir=${coverageDir}`, scope], {
      cwd: repoRoot,
      stdio: "ignore",
    });
    child.on("close", () => {
      readLcov(coverageDir).then(resolve).catch(reject);
    });
    child.on("error", () => {
      resolve([]);
    });
  });
}

// Run Bun coverage for every scope the target files belong to, then merge.
// With no files, measure the default scope set (the repo's test roots).
export async function runCoverage(files: string[]): Promise<FileCoverage[]> {
  const scopes = files.length > 0 ? resolveScopes(files) : DEFAULT_SCOPES;
  const reports = await Promise.all(scopes.map(runScope));
  return merge(...reports);
}

export const DEFAULT_SCOPES = ["./.claude", "./user", "packages/"];
