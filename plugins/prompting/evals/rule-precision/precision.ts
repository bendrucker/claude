#!/usr/bin/env bun
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Command, InvalidArgumentError } from "@commander-js/extra-typings";
import { table } from "table";
import { z } from "zod";
import { lint, VALE_CONFIG } from "../../skills/scan/scripts/vale";
import { wilson } from "../../../../packages/evals/stats";

export interface CheckScore {
  check: string;
  flagged: number;
  confirmed: number;
  precision: number;
  low: number;
  high: number;
}

export interface Labels {
  /** Prose lines the commits removed, whatever the reason. */
  deleted: number;
  /** Prose lines the commits read, deleted or kept. */
  prose: number;
  docs: number;
}

/**
 * The share of prose these commits deleted. A rule that flagged lines at random
 * would land here, so it is the floor a rule has to beat to carry information.
 */
export function baseRate(labels: Labels): number {
  return labels.prose === 0 ? 0 : labels.deleted / labels.prose;
}

// An inherited GIT_DIR or GIT_INDEX_FILE, as a pre-commit hook sets, would override `cwd` and read another repo.
const repoEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

function git(repo: string, args: string[]): string {
  const run = Bun.spawnSync(["git", ...args], {
    cwd: repo,
    env: repoEnv,
    stdout: "pipe",
    stderr: "pipe",
  });
  return run.success ? run.stdout.toString() : "";
}

/**
 * Old-file line numbers a commit removed or rewrote. A rule that flags one of
 * these lines flagged something a human went on to cut.
 */
export function deletedLines(
  repo: string,
  parent: string,
  commit: string,
  file: string,
): Set<number> {
  const removed = new Set<number>();
  let line = 0;
  for (const text of git(repo, ["diff", "-U0", parent, commit, "--", file]).split("\n")) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+/.exec(text);
    if (hunk) {
      line = Number(hunk[1]);
      continue;
    }
    if (text.startsWith("---")) {
      continue;
    }
    if (text.startsWith("-")) {
      removed.add(line);
      line++;
    } else if (!text.startsWith("+") && !text.startsWith("\\")) {
      line++;
    }
  }
  return removed;
}

/**
 * A config that lints with `rules` alone, under the scopes and ignores of
 * `base`. Each rule keeps its file name as its check name in the `Prompting`
 * style, so a candidate sharing a shipped name stands in for it.
 */
export async function candidateConfig(rules: readonly string[], base: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "rule-precision-config-"));
  const style = join(dir, "styles", "Prompting");
  await mkdir(style, { recursive: true });
  await Promise.all(rules.map((rule) => Bun.write(join(style, basename(rule)), Bun.file(rule))));
  const ini = (await Bun.file(base).text()).replace(
    /^StylesPath\s*=.*$/m,
    `StylesPath = ${join(dir, "styles")}`,
  );
  const config = join(dir, ".vale.ini");
  await Bun.write(config, ini);
  return config;
}

interface PreImage {
  before: string;
  removed: Set<number>;
}

/** Local clones that qualified labels (`owner/repo@sha`) read history from. */
export const DEFAULT_CHECKOUTS: Readonly<Record<string, string>> = {
  "bendrucker/dotfiles": join(homedir(), ".dotfiles"),
};

const QUALIFIED_LABEL = /^(?<name>[\w.-]+\/[\w.-]+)@(?<commit>\w+)$/;

/** Maps a label to the repository and commit it names, bare labels reading from `repo`. */
export function resolveLabel(
  label: string,
  repo: string,
  checkouts: Readonly<Record<string, string>>,
): { repo: string; commit: string } {
  const groups = QUALIFIED_LABEL.exec(label)?.groups;
  if (groups?.name === undefined || groups.commit === undefined) {
    return { repo, commit: label };
  }
  const checkout = checkouts[groups.name];
  if (checkout === undefined) {
    throw new Error(
      `label ${label}: no checkout for ${groups.name}, pass --checkout ${groups.name}=<path>`,
    );
  }
  return { repo: checkout, commit: groups.commit };
}

function documents(
  base: string,
  entries: string[],
  checkouts: Readonly<Record<string, string>>,
  labels: Labels,
): PreImage[] {
  const docs: PreImage[] = [];
  for (const label of entries) {
    const { repo, commit } = resolveLabel(label, base, checkouts);
    if (git(repo, ["rev-parse", "--verify", "--quiet", `${commit}^{commit}`]).trim() === "") {
      throw new Error(`label ${label} does not resolve in ${repo}. Fetch it or pass --checkout.`);
    }
    const parent = git(repo, ["rev-parse", `${commit}^`]).trim();
    if (parent.length === 0) {
      continue;
    }
    const touched = git(repo, ["diff", "--name-only", parent, commit])
      .trim()
      .split("\n")
      .filter((file) => file.endsWith(".md"));

    for (const file of touched) {
      const before = git(repo, ["show", `${parent}:${file}`]);
      if (before.length === 0) {
        continue;
      }
      labels.docs++;
      const removed = deletedLines(repo, parent, commit, file);
      for (const [index, text] of before.split("\n").entries()) {
        if (!/\w/.test(text)) {
          continue;
        }
        labels.prose++;
        if (removed.has(index + 1)) {
          labels.deleted++;
        }
      }
      docs.push({ before, removed });
    }
  }
  return docs;
}

export async function measure(
  repo: string,
  commits: string[],
  config: string = VALE_CONFIG,
  checkouts: Readonly<Record<string, string>> = DEFAULT_CHECKOUTS,
): Promise<{ scores: CheckScore[]; labels: Labels }> {
  const flagged = new Map<string, number>();
  const confirmed = new Map<string, number>();
  const labels: Labels = { deleted: 0, prose: 0, docs: 0 };
  const docs = documents(repo, commits, checkouts, labels);

  // Vale lints files, so each pre-image is written out and the set linted in one run.
  const dir = await mkdtemp(join(tmpdir(), "rule-precision-docs-"));
  try {
    const paths = docs.map((_, index) => join(dir, `${index}.md`));
    await Promise.all(docs.map((doc, index) => Bun.write(paths[index] ?? "", doc.before)));
    const alerts = await lint(paths, { config });
    for (const [index, doc] of docs.entries()) {
      for (const alert of alerts.get(paths[index] ?? "") ?? []) {
        flagged.set(alert.Check, (flagged.get(alert.Check) ?? 0) + 1);
        if (doc.removed.has(alert.Line)) {
          confirmed.set(alert.Check, (confirmed.get(alert.Check) ?? 0) + 1);
        }
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  const scores = [...flagged.entries()]
    .map(([check, total]) => {
      const hits = confirmed.get(check) ?? 0;
      const [low, high] = wilson(hits, total);
      return { check, flagged: total, confirmed: hits, precision: hits / total, low, high };
    })
    .toSorted((a, b) => b.precision - a.precision);
  return { scores, labels };
}

function percent(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

/**
 * A rule the labeled history barely exercises cannot be judged by it. Saying so
 * keeps a commit that was not looking for this defect class from reading as
 * evidence against the rule.
 */
export function verdict(entry: CheckScore, floor: number, minFlagged: number): string {
  if (entry.flagged < minFlagged) {
    return "too few to judge";
  }
  return entry.low >= floor ? "clears" : "unproven";
}

export function render(
  scores: CheckScore[],
  labels: Labels,
  floor: number,
  minFlagged: number,
): string {
  const rows = scores.map((entry) => [
    entry.check,
    String(entry.flagged),
    String(entry.confirmed),
    percent(entry.precision),
    `${percent(entry.low)} - ${percent(entry.high)}`,
    verdict(entry, floor, minFlagged),
  ]);
  const header = ["Check", "Flagged", "Cut by hand", "Precision", "95% interval", "Verdict"];
  const preamble = [
    `ground truth: ${labels.deleted} of ${labels.prose} prose lines removed across ${labels.docs} documents`,
    `a check clears when its interval's lower bound reaches ${percent(floor)} on ${minFlagged}+ hits`,
    "precision here is a lower bound: the human cut what they were looking for, not every defect",
  ].join("\n");
  return `${preamble}\n${table([header, ...rows])}`;
}

const LABELS_FILE = join(import.meta.dir, "labels.json");

const labelSources = z.object({ human: z.array(z.string()), agent: z.array(z.string()) });

export type LabelSources = z.infer<typeof labelSources>;

export async function loadLabelSources(path: string = LABELS_FILE): Promise<LabelSources> {
  return labelSources.parse(await Bun.file(path).json());
}

/**
 * Scores each non-empty source on its own labels and floor. Only the human
 * source sets `failed`: the judge behind the agent labels shares doctrine
 * vocabulary with the rules, so its table informs and never gates.
 */
export async function scoreSources(
  repo: string,
  sources: LabelSources,
  config: string,
  options: {
    minFlagged: number;
    minPrecision?: number | undefined;
    checkouts?: Readonly<Record<string, string>>;
  },
): Promise<{ output: string; failed: boolean; empty: boolean }> {
  const named = (["human", "agent"] as const).filter((name) => sources[name].length > 0);
  const sections: string[] = [];
  let failed = false;
  let empty = false;
  const measured = await Promise.all(
    named.map((name) => measure(repo, sources[name], config, options.checkouts)),
  );
  for (const [index, name] of named.entries()) {
    const { scores, labels } = measured[index] ?? {
      scores: [],
      labels: { deleted: 0, prose: 0, docs: 0 },
    };
    if (scores.length === 0) {
      if (name === "human") {
        empty = true;
      }
      sections.push(`${name} labels: no check matched anything in the labeled history.`);
      continue;
    }
    const floor = options.minPrecision ?? baseRate(labels);
    const body = render(scores, labels, floor, options.minFlagged);
    const heading = `${name} labels${name === "agent" ? " (report only)" : ""}`;
    sections.push(named.length > 1 ? `${heading}\n${body}` : body);
    if (name === "human") {
      failed = scores.some((entry) => entry.flagged >= options.minFlagged && entry.low < floor);
    }
  }
  return { output: sections.join("\n\n"), failed, empty };
}

function number(value: string): number {
  const n = Number(value);
  if (Number.isNaN(n)) {
    throw new InvalidArgumentError("Not a number.");
  }
  return n;
}

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

export const program = new Command("rule-precision")
  .description(
    "Score Vale checks by per-line precision against commits where a human deleted prose. A check clears when its interval beats the rate at which those commits deleted prose at all. Exits non-zero when a check with enough hits fails to clear.",
  )
  .option(
    "--commit <sha>",
    "Commit where a human deleted prose, gating the exit code (repeatable)",
    collect,
    [],
  )
  .option(
    "--agent-commit <sha>",
    "Commit whose cuts an LLM judge proposed and a human accepted, reported without gating (repeatable)",
    collect,
    [],
  )
  .option(
    "--rule <file>",
    "Vale rule file to score instead of the shipped style (repeatable)",
    collect,
    [],
  )
  .option(
    "--config <file>",
    "Vale config to lint with, such as an overlay of the shipped one",
    VALE_CONFIG,
  )
  .option("--repo <path>", "Repository to read history from", ".")
  .option(
    "--checkout <entry>",
    "Local clone a qualified label (owner/repo@sha) reads from, as owner/repo=path (repeatable)",
    collect,
    [],
  )
  .option("--min-precision <n>", "Precision floor, overriding the measured base rate", number)
  .option(
    "--min-flagged <n>",
    "Hits a check needs before the labeled history can judge it",
    number,
    10,
  )
  .action(async (flags) => {
    const tracked = await loadLabelSources();
    const sources: LabelSources = {
      human: flags.commit.length > 0 ? flags.commit : tracked.human,
      agent: [...tracked.agent, ...flags.agentCommit],
    };

    const checkouts: Record<string, string> = { ...DEFAULT_CHECKOUTS };
    for (const entry of flags.checkout) {
      const split = entry.indexOf("=");
      if (split <= 0) {
        throw new Error(`--checkout ${entry}: expected owner/repo=path`);
      }
      checkouts[entry.slice(0, split)] = entry.slice(split + 1);
    }

    const config =
      flags.rule.length > 0 ? await candidateConfig(flags.rule, flags.config) : flags.config;
    const result = await scoreSources(flags.repo, sources, config, {
      minFlagged: flags.minFlagged,
      minPrecision: flags.minPrecision,
      checkouts,
    });
    if (config !== flags.config) {
      await rm(dirname(config), { recursive: true, force: true });
    }

    if (result.empty) {
      console.error("No check matched anything in the labeled history. Nothing was measured.");
      process.exit(1);
    }
    console.log(result.output);
    process.exit(result.failed ? 1 : 0);
  });

if (import.meta.main) {
  await program.parseAsync();
}
