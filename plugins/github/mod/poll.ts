import { parsePrUrl } from "./discover.ts";
import type { PrRef } from "./discover.ts";

/** Which PR a `gh pr checks|view` names: the branch's when it names none. */
export type Target =
  | { kind: "branch" }
  | { kind: "url"; ref: PrRef }
  | { kind: "number"; pr: number; repo: string | undefined }
  | { kind: "other"; selector: string };

/** A Bash command that waits on a PR's state rather than reading it once. */
export interface Poll {
  kind: "loop" | "watch" | "sleep";
  target: Target;
}

// `gh pr checks|view` and its arguments, up to the next shell operator or the
// end of a command substitution.
const GH_PR = /\bgh\s+pr\s+(checks|view)\b([^;&|\n)`]*)/;
const LOOP = /\b(?:until|while|for)\b[\s\S]*?\bdo\b[\s\S]*?\bsleep\s/;
const SLEEP = /(?:^|[\s;&|(])sleep\s+\d/;

/** Flags of `gh pr checks` and `gh pr view` that take the next token as their value. */
const VALUED = new Set([
  "-R",
  "--repo",
  "-i",
  "--interval",
  "--json",
  "-q",
  "--jq",
  "-t",
  "--template",
]);

const unquoted = (token: string) => token.replaceAll(/^["']|["']$/g, "");

function argsOf(text: string): {
  selector: string | undefined;
  repo: string | undefined;
  isWatch: boolean;
} {
  const tokens = text.trim().split(/\s+/).filter(Boolean).map(unquoted);
  let selector: string | undefined;
  let repo: string | undefined;
  let isWatch = false;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? "";
    const [flag = "", inline] = token.split("=", 2);
    if (flag === "--watch") {
      isWatch = true;
    }
    if (flag === "-R" || flag === "--repo") {
      repo = inline ?? tokens[i + 1];
    }
    if (token.startsWith("-")) {
      if (inline === undefined && VALUED.has(flag)) {
        i++;
      }
    } else {
      selector ??= token;
    }
  }
  return { selector, repo, isWatch };
}

function targetOf(selector: string | undefined, repo: string | undefined): Target {
  if (selector === undefined) {
    return { kind: "branch" };
  }
  const ref = parsePrUrl(selector);
  if (ref !== undefined) {
    return { kind: "url", ref };
  }
  const number = /^#?(\d+)$/.exec(selector)?.[1];
  if (number !== undefined) {
    return { kind: "number", pr: Number(number), repo };
  }
  return { kind: "other", selector };
}

/** The wait a command does on a PR, or undefined for one that reads it once or not at all. */
export function pollOf(command: string): Poll | undefined {
  const match = GH_PR.exec(command);
  if (match === null) {
    return undefined;
  }
  const [, sub, rest = ""] = match;
  const { selector, repo, isWatch } = argsOf(rest);
  const target = targetOf(selector, repo);
  if (LOOP.test(command)) {
    return { kind: "loop", target };
  }
  if (sub === "checks" && isWatch) {
    return { kind: "watch", target };
  }
  if (SLEEP.test(command.slice(0, match.index))) {
    return { kind: "sleep", target };
  }
  return undefined;
}

/** Whether `repo`, as `-R` takes it (`owner/repo` or `host/owner/repo`), names the PR at `url`. */
export function isRepoOf(url: string, repo: string): boolean {
  const [, owner = "", name = ""] = new URL(url).pathname.split("/");
  return repo.toLowerCase().split("/").slice(-2).join("/") === `${owner}/${name}`.toLowerCase();
}

export function commandOf(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null || !("command" in input)) {
    return undefined;
  }
  return typeof input.command === "string" ? input.command : undefined;
}
