import type { EngineInterface } from "claude-code";
import { FULL_EVERY_MS } from "./cadence.ts";
import { parsePrUrl } from "./discover.ts";
import { emit } from "./emit.ts";
import { nameOf } from "./message.ts";
import { snapshotOf } from "./snapshot.ts";
import type { Snapshot } from "./snapshot.ts";
import { keyOf } from "./tracking.ts";
import type { Read, Tracked, Watch } from "./tracking.ts";
import { EXTRAS_QUERY, parseExtras, parseView, VIEW_FIELDS } from "./view.ts";
import type { Extras, PrView } from "./view.ts";

// Skipped when origin/HEAD is unset and the real default branch is unknown.
// gh's answer in a checkout whose remotes are on another forge.
const FOREIGN = /none of the git remotes .* known GitHub host/i;
const DEFAULT_BRANCHES = new Set(["main", "master"]);

async function isDefaultBranch($: EngineInterface, cwd: string, branch: string): Promise<boolean> {
  const origin = await $.process.run(
    ["git", "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"],
    { cwd },
  );
  if (origin.exitCode !== 0) {
    return DEFAULT_BRANCHES.has(branch);
  }
  return origin.stdout.trim() === `origin/${branch}`;
}

// The login only filters the viewer's own feedback, so a token that cannot read
// it leaves that feedback unfiltered rather than failing the poll.
async function meOf(
  $: EngineInterface,
  watch: Watch,
  cwd: string,
  url: string,
): Promise<string | undefined> {
  const host = new URL(url).hostname;
  const known = watch.me.get(host);
  if (known !== undefined) {
    return known;
  }
  const argv = ["gh", "api", "user", "--hostname", host, "--jq", ".login"];
  const user = await $.process.run(argv, { cwd, timeoutMs: 20_000 });
  const login = user.stdout.trim();
  if (user.exitCode !== 0 || login === "") {
    return undefined;
  }
  watch.me.set(host, login);
  return login;
}

// The extras only place quotes and fill the footer and pane, so a failed read
// keeps the last answer for the same PR rather than failing the poll.
async function extrasOf(
  $: EngineInterface,
  t: Tracked,
  cwd: string,
  url: string,
): Promise<Extras | undefined> {
  try {
    const extras = await readExtras($, cwd, url);
    t.extras = { url, extras };
    return extras;
  } catch (error) {
    emit(
      $,
      "extras.read",
      { error: error instanceof Error ? error.message : String(error) },
      false,
    );
    return t.extras?.url === url ? t.extras.extras : undefined;
  }
}

async function readExtras($: EngineInterface, cwd: string, url: string): Promise<Extras> {
  const { hostname, pathname } = new URL(url);
  const [, owner = "", name = "", , pr = ""] = pathname.split("/");
  const argv = ["gh", "api", "graphql", "--hostname", hostname, "-f", `query=${EXTRAS_QUERY}`];
  argv.push("-f", `owner=${owner}`, "-f", `name=${name}`, "-F", `pr=${pr}`);
  const result = await $.process.run(argv, { cwd, timeoutMs: 20_000 });
  if (result.exitCode !== 0) {
    const line = result.stderr.trim().split("\n")[0] ?? "";
    throw new Error(line === "" ? `gh api graphql exited ${result.exitCode}` : line);
  }
  const extras = parseExtras(result.stdout);
  if (extras === undefined) {
    throw new Error("gh api graphql returned an unexpected shape");
  }
  return extras;
}

// Every worktree of the repository shares one object store, so only a push from
// another clone or from GitHub itself leaves the head unknown here. Only exit 1
// means a missing object, so a failing git reads as known rather than crying push.
async function isKnown($: EngineInterface, cwd: string, sha: string): Promise<boolean> {
  const argv = ["git", "rev-parse", "--verify", "--quiet", `${sha}^{commit}`];
  const result = await $.process.run(argv, { cwd });
  return result.exitCode !== 1;
}

// Whether the checkout's origin is the PR's repository, the only one whose commits it holds.
async function isLocalRepo($: EngineInterface, cwd: string, url: string): Promise<boolean> {
  const remote = await $.process.run(["git", "remote", "get-url", "origin"], { cwd });
  if (remote.exitCode !== 0) {
    return false;
  }
  const repo = nameOf(url).split("#")[0]?.toLowerCase() ?? "";
  const path = remote.stdout
    .trim()
    .replace(/\.git$/, "")
    .toLowerCase();
  return path.endsWith(`/${repo}`) || path.endsWith(`:${repo}`);
}

// A commit once present stays present, so only a new or missing head is checked again.
async function isHeadKnownOf(
  $: EngineInterface,
  t: Tracked,
  cwd: string,
  view: PrView,
): Promise<boolean> {
  const prev = t.snapshot;
  if (prev?.head === view.headRefOid && prev.isHeadKnown) {
    return true;
  }
  if (!t.isBranch && !(await isLocalRepo($, cwd, view.url))) {
    return true;
  }
  return isKnown($, cwd, view.headRefOid);
}

interface Probe {
  name: string;
  path: string;
  etag: string | undefined;
  isSame: boolean;
}

// gh exits 1 on a 304, so the status line decides rather than the exit code.
async function probe(
  $: EngineInterface,
  cwd: string,
  host: string,
  [name, path]: [string, string],
  sent: string | undefined,
): Promise<Probe> {
  const argv = ["gh", "api", "-i", "--silent", "--hostname", host, path];
  if (sent !== undefined) {
    argv.push("-H", `If-None-Match: ${sent}`);
  }
  const { stdout } = await $.process.run(argv, { cwd, timeoutMs: 20_000 });
  const isSame = /^HTTP\/\S+ 304\b/.test(stdout);
  // A 304 carries the strong form of a weak ETag, so the one sent is kept.
  const etag = isSame ? sent : /^etag:\s*(.+?)\s*$/im.exec(stdout)?.[1];
  return { name, path, etag, isSame };
}

/**
 * Which of the REST resources behind a snapshot changed since the last probe,
 * and their ETags, kept only once a read has seen what they describe. A 304
 * spends no rate limit, and together they move on a push, a check, a review, a
 * comment, a mergeability answer, and a merge or close.
 */
async function changedOf(
  $: EngineInterface,
  t: Tracked,
  cwd: string,
  prev: Snapshot,
): Promise<{ changed: string[]; etags: Map<string, string> }> {
  const { hostname, pathname } = new URL(prev.url);
  const repo = `repos${pathname.split("/pull/")[0]}`;
  const paths: [string, string][] = [
    ["pull", `${repo}/pulls/${prev.pr}`],
    ["reviews", `${repo}/pulls/${prev.pr}/reviews?per_page=100`],
    ["checks", `${repo}/commits/${prev.head}/check-runs?per_page=100`],
    ["statuses", `${repo}/commits/${prev.head}/status?per_page=100`],
  ];
  const probes = await Promise.all(
    paths.map((entry) => probe($, cwd, hostname, entry, t.etags.get(entry[1]))),
  );
  const etags = new Map(probes.flatMap((p) => (p.etag === undefined ? [] : [[p.path, p.etag]])));
  return { changed: probes.filter((p) => !p.isSame).map((p) => p.name), etags };
}

// A merged or closed PR keeps answering 304, so a new PR on its branch needs the
// full read, as does a mergeability GitHub has yet to decide.
function isProbedOf(t: Tracked, now: number, matches: (last: Snapshot) => boolean): boolean {
  const last = t.last?.snapshot;
  return (
    t.snapshot !== undefined &&
    !t.isFullDue &&
    now - t.fullAt < FULL_EVERY_MS &&
    last !== undefined &&
    matches(last) &&
    last.state === "OPEN" &&
    last.block !== undefined
  );
}

export async function readPr(
  $: EngineInterface,
  watch: Watch,
  t: Tracked,
  now: number,
): Promise<Read> {
  const cwd = await $.session.cwd();
  let branch = "";
  let argv: string[];
  if (t.isBranch) {
    const head = await $.process.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], { cwd });
    branch = head.stdout.trim();
    if (head.exitCode !== 0) {
      return { kind: "none", reason: "no git", branch };
    }
    if (branch === "HEAD") {
      return { kind: "none", reason: "detached", branch };
    }
    if (await isDefaultBranch($, cwd, branch)) {
      return { kind: "none", reason: "default branch", branch };
    }
    argv = ["gh", "pr", "view", "--json", VIEW_FIELDS];
  } else {
    const ref = parsePrUrl(t.snapshot?.url ?? t.url ?? "");
    if (ref === undefined) {
      throw new Error(`not a pull request: ${t.key}`);
    }
    argv = ["gh", "pr", "view", String(ref.pr), "-R", `${ref.host}/${ref.owner}/${ref.repo}`];
    argv.push("--json", VIEW_FIELDS);
  }
  const last = t.last;
  const isProbed = isProbedOf(t, now, (snapshot) =>
    t.isBranch ? last?.cwd === cwd && last.branch === branch : keyOf(snapshot.url) === t.key,
  );
  const probed =
    isProbed && last !== undefined ? await changedOf($, t, cwd, last.snapshot) : undefined;
  const changed = probed?.changed;
  if (probed?.changed.length === 0 && last !== undefined) {
    const cache = { last, etags: probed.etags };
    return { kind: "pr", snapshot: last.snapshot, read: "hit", changed, cache };
  }
  const view = await $.process.run(argv, { cwd, timeoutMs: 20_000 });
  if (view.exitCode !== 0) {
    if (t.isBranch && /no pull requests found/i.test(view.stderr)) {
      return { kind: "none", reason: "no pr", branch };
    }
    if (t.isBranch && FOREIGN.test(view.stderr)) {
      return { kind: "none", reason: "not github", branch };
    }
    const line = view.stderr.trim().split("\n")[0] ?? "";
    throw new Error(line === "" ? `gh exited ${view.exitCode}` : line);
  }
  const parsed = parseView(view.stdout);
  if (parsed === undefined) {
    throw new Error("gh pr view returned an unexpected shape");
  }
  const [me, isHeadKnown, extras] = await Promise.all([
    meOf($, watch, cwd, parsed.url),
    isHeadKnownOf($, t, cwd, parsed),
    extrasOf($, t, cwd, parsed.url),
  ]);
  const turns = [...watch.turns.values()];
  const snapshot = snapshotOf(parsed, { me, isHeadKnown, noise: watch.noise, turns, extras });
  const cache = { last: { cwd, branch, snapshot }, etags: probed?.etags ?? t.etags };
  return { kind: "pr", snapshot, read: changed === undefined ? "full" : "miss", changed, cache };
}
