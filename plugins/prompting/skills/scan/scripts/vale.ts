import { join } from "node:path";
import { lint as runVale } from "@bendrucker/claude-vale-runner";

export { Alert } from "@bendrucker/claude-vale-runner";

export const VALE_CONFIG = join(import.meta.dirname, "..", "..", "..", ".vale.ini");

export interface LintOptions {
  config?: string;
  /** Vale's `--glob`, which filters the files it reads under each path. */
  glob?: string;
}

/**
 * Alerts for each file under `paths`, keyed by Vale's cleaned path and
 * ordered by position. A file without alerts is absent.
 */
export function lint(
  paths: readonly string[],
  { config = VALE_CONFIG, glob }: LintOptions = {},
): ReturnType<typeof runVale> {
  return runVale(paths, glob === undefined ? { config } : { config, glob });
}
