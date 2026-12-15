import { parseMrUrl } from "./discover.ts";
import type { MrRef } from "./discover.ts";

/**
 * The MR or pipeline a `glab` read selects: the branch's MR by default, an MR
 * by iid or URL, a pipeline by id, or a pipeline list by ref or sha.
 */
export type Target =
  | { kind: "branch" }
  | { kind: "url"; ref: MrRef }
  | { kind: "iid"; iid: number; project: string | undefined }
  | { kind: "pipeline"; id: number }
  | { kind: "ref"; ref: string }
  | { kind: "sha"; sha: string }
  | { kind: "other" };

/** A Bash command that waits on an MR's state rather than reading it once. */
export interface Poll {
  kind: "loop" | "live" | "sleep";
  target: Target;
}

// `glab ci status|view|get`, `glab mr view`, or `glab api`, with its arguments
// up to the next shell operator or the end of a command substitution.
const GLAB = /\bglab\s+(ci\s+(?:status|view|get)|mr\s+view|api)\b([^;&|\n)`]*)/;
const LOOP = /\b(?:until|while|for)\b[\s\S]*?\bdo\b[\s\S]*?\bsleep\s/;
const SLEEP = /(?:^|[\s;&|(])sleep\s+\d/;

// `projects/<id or path>/merge_requests/<iid>` and `projects/<id or path>/pipelines[/<id>]`.
const API_MR = /^\/?projects\/([^/?\s]+)\/merge_requests\/(\d+)/;
const API_PIPELINES = /^\/?projects\/[^/?\s]+\/pipelines(?:\/(\d+))?(?:\?(\S*))?/;

/** Flags of the matched `glab` commands that take the next token as their value. */
const VALUED = new Set([
  "-R",
  "--repo",
  "-b",
  "--branch",
  "-p",
  "--pipeline-id",
  "-F",
  "--output",
  "--merge-request",
  "--status",
  "-X",
  "--method",
  "-f",
  "--field",
  "-H",
  "--header",
  "--hostname",
  "--jq",
  "-q",
]);

const unquoted = (token: string) => token.replaceAll(/^["']|["']$/g, "");

interface Args {
  positional: string[];
  flags: Map<string, string | true>;
}

function argsOf(text: string): Args {
  const tokens = text.trim().split(/\s+/).filter(Boolean).map(unquoted);
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? "";
    if (!token.startsWith("-")) {
      positional.push(token);
      continue;
    }
    const [flag = "", inline] = token.split("=", 2);
    if (inline !== undefined) {
      flags.set(flag, inline);
    } else if (VALUED.has(flag)) {
      flags.set(flag, tokens[++i] ?? "");
    } else {
      flags.set(flag, true);
    }
  }
  return { positional, flags };
}

const flagOf = (args: Args, ...names: string[]): string | undefined => {
  for (const name of names) {
    const value = args.flags.get(name);
    if (typeof value === "string") {
      return value;
    }
  }
  return undefined;
};

function apiTargetOf(path: string): Target {
  const mr = API_MR.exec(path);
  if (mr !== null) {
    const [, project = "", iid = ""] = mr;
    const isPlaceholder = project === ":id" || project === ":fullpath";
    return {
      kind: "iid",
      iid: Number(iid),
      project: isPlaceholder ? undefined : decodeURIComponent(project),
    };
  }
  const pipelines = API_PIPELINES.exec(path);
  if (pipelines === null) {
    return { kind: "other" };
  }
  const [, id, query = ""] = pipelines;
  if (id !== undefined) {
    return { kind: "pipeline", id: Number(id) };
  }
  const params = new URLSearchParams(query);
  const sha = params.get("sha");
  if (sha !== null && sha !== "") {
    return { kind: "sha", sha };
  }
  const ref = params.get("ref");
  return ref !== null && ref !== "" ? { kind: "ref", ref } : { kind: "other" };
}

function targetOf(command: string, args: Args): Target {
  if (command === "api") {
    return apiTargetOf(args.positional[0] ?? "");
  }
  const pipeline = flagOf(args, "-p", "--pipeline-id");
  if (pipeline !== undefined && /^\d+$/.test(pipeline)) {
    return { kind: "pipeline", id: Number(pipeline) };
  }
  const branch = flagOf(args, "-b", "--branch");
  if (branch !== undefined) {
    return { kind: "ref", ref: branch };
  }
  const selector = command.startsWith("mr") ? args.positional[0] : undefined;
  if (selector === undefined) {
    return { kind: "branch" };
  }
  const ref = parseMrUrl(selector);
  if (ref !== undefined) {
    return { kind: "url", ref };
  }
  const iid = /^!?(\d+)$/.exec(selector)?.[1];
  if (iid !== undefined) {
    return { kind: "iid", iid: Number(iid), project: flagOf(args, "-R", "--repo") };
  }
  return { kind: "ref", ref: selector };
}

/** The wait a command does on an MR or its pipeline, or undefined for one that reads it once or not at all. */
export function pollOf(command: string): Poll | undefined {
  const match = GLAB.exec(command);
  if (match === null) {
    return undefined;
  }
  const [, sub = "", rest = ""] = match;
  const name = sub.replaceAll(/\s+/g, " ");
  const args = argsOf(rest);
  const target = targetOf(name === "api" ? "api" : name, args);
  if (LOOP.test(command)) {
    return { kind: "loop", target };
  }
  const isLive = args.flags.has("--live") || args.flags.has("-l");
  if ((name === "ci status" || name === "ci view") && isLive) {
    return { kind: "live", target };
  }
  if (SLEEP.test(command.slice(0, match.index))) {
    return { kind: "sleep", target };
  }
  return undefined;
}

/** Whether `project`, as `-R` or an API path names it, is the MR's project at `url` or its numeric id. */
export function isProjectOf(url: string, projectId: number, project: string): boolean {
  if (/^\d+$/.test(project)) {
    return Number(project) === projectId;
  }
  const ref = parseMrUrl(url);
  if (ref === undefined) {
    return false;
  }
  const path = project.toLowerCase().replace(/^https?:\/\//, "");
  const full = `${ref.host}/${ref.projectPath}`.toLowerCase();
  return path === full || path === ref.projectPath.toLowerCase();
}

export function commandOf(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null || !("command" in input)) {
    return undefined;
  }
  return typeof input.command === "string" ? input.command : undefined;
}
