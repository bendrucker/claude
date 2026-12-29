#!/usr/bin/env bun

import { $ } from "bun";
import { Command, InvalidArgumentError } from "@commander-js/extra-typings";
import { z } from "zod";
import { MergeRequestDetail, arm, errorText, mergeArgs } from "../../../scripts/merge";
import type { Json, JsonObject } from "../../../json.ts";

const StackMR = MergeRequestDetail.extend({
  reviewers: z.array(z.looseObject({ username: z.string() })).optional(),
  merge_commit_sha: z.string().nullish(),
  squash_commit_sha: z.string().nullish(),
});
type MR = z.infer<typeof StackMR>;
export type LogEvent = Record<string, Json | undefined>;
type Log = (event: LogEvent) => void;

export interface Forge {
  get: (iid: number) => Promise<MR>;
  /** The open MR from this branch, else the one that merged most recently. */
  bySource: (branch: string) => Promise<MR | null>;
  /** Open MRs into this branch. */
  byTarget: (branch: string) => Promise<MR[]>;
  /** MRs whose diff carried this commit. */
  byCommit: (sha: string) => Promise<{ iid: number; state: string }[]>;
  /** Every head SHA the MR has had, newest first. */
  heads: (iid: number) => Promise<string[]>;
  retarget: (iid: number, branch: string) => Promise<void>;
  arm: (iid: number, squash: boolean) => Promise<void>;
  note: (iid: number, body: string) => Promise<void>;
}

const Iids = z.array(
  z.looseObject({ iid: z.number(), source_project_id: z.number(), target_project_id: z.number() }),
);
const Linked = z.array(z.looseObject({ iid: z.number(), state: z.string() }));
const Versions = z.array(z.looseObject({ head_commit_sha: z.string() }));

async function api<T>(
  schema: z.ZodType<T>,
  path: string,
  query: Record<string, string> = {},
): Promise<T> {
  const fields = Object.entries(query).flatMap(([k, v]) => ["-f", `${k}=${v}`]);
  return schema.parse(await $`glab api projects/:id/${path} -X GET ${fields}`.quiet().json());
}

export function glabForge(): Forge {
  const get = async (iid: number) => api(StackMR, `merge_requests/${iid}`);
  // A fork MR with the same branch name is not part of this stack.
  const list = async (query: Record<string, string>) =>
    (await api(Iids, "merge_requests", query)).filter(
      (m) => m.source_project_id === m.target_project_id,
    );
  return {
    get,
    bySource: async (branch) => {
      const [mr] = [
        ...(await list({ source_branch: branch, state: "opened" })),
        ...(await list({ source_branch: branch, state: "merged", order_by: "updated_at" })),
      ];
      return mr ? get(mr.iid) : null;
    },
    byTarget: async (branch) =>
      Promise.all((await list({ target_branch: branch, state: "opened" })).map((m) => get(m.iid))),
    byCommit: async (sha) => api(Linked, `repository/commits/${sha}/merge_requests`),
    heads: async (iid) =>
      (await api(Versions, `merge_requests/${iid}/versions`)).map((v) => v.head_commit_sha),
    retarget: async (iid, branch) => {
      await $`glab mr update ${iid} --target-branch ${branch}`.quiet();
    },
    arm: (iid, squash) =>
      arm(() => $`glab ${mergeArgs(String(iid), { autoMerge: true, squash })}`.quiet()),
    note: async (iid, body) => {
      await $`glab mr note create ${iid} -m ${body}`.quiet();
    },
  };
}

async function git(
  args: string[],
  dir?: string,
): Promise<{ ok: boolean; out: string; err: string }> {
  const r = await $`git ${dir == null ? [] : ["-C", dir]} ${args}`.nothrow().quiet();
  return { ok: r.exitCode === 0, out: r.stdout.toString().trim(), err: r.stderr.toString().trim() };
}

async function must(args: string[], dir?: string): Promise<string> {
  const r = await git(args, dir);
  if (!r.ok) {
    throw new Error(`git ${args.join(" ")}: ${r.err}`);
  }
  return r.out;
}

const isAncestor = async (a: string, b: string) =>
  (await git(["merge-base", "--is-ancestor", a, b])).ok;

export interface Stack {
  trunk: string;
  /** Every layer after its parent, with merged layers still below the open ones. */
  layers: MR[];
}

export async function discover(forge: Forge, start: MR): Promise<Stack> {
  const layers = [start];
  let trunk = start.target_branch;
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop
    const below = await forge.bySource(trunk);
    if (!below) {
      break;
    }
    if (layers.some((l) => l.iid === below.iid)) {
      throw new Error(`!${below.iid} targets its own stack`);
    }
    layers.unshift(below);
    trunk = below.target_branch;
  }
  // A parent can have several children, so collect the tree above the chain breadth first.
  for (const layer of layers) {
    // oxlint-disable-next-line no-await-in-loop
    const children = await (layer.state === "merged"
      ? carriers(forge, layer)
      : forge.byTarget(layer.source_branch));
    for (const child of children) {
      if (!layers.some((l) => l.iid === child.iid)) {
        layers.push(child);
      }
    }
  }
  return { trunk, layers };
}

/**
 * Open MRs into a merged layer's branch, plus those GitLab retargeted when it deleted the branch,
 * which still carry one of the layer's heads.
 */
async function carriers(forge: Forge, merged: MR): Promise<MR[]> {
  const heads = [...new Set([merged.sha, ...(await forge.heads(merged.iid))])].filter(
    (h): h is string => h != null && h !== "",
  );
  const found = await Promise.all([
    forge.byTarget(merged.source_branch),
    ...heads.map(async (h) => (await forge.byCommit(h)).filter((m) => m.state === "opened")),
  ]);
  const iids = [...new Set(found.flat().map((m) => m.iid))].filter((iid) => iid !== merged.iid);
  // Layers further up carry the heads too, but target their own parent.
  const below = new Set([merged.source_branch, merged.target_branch]);
  return (await Promise.all(iids.map((iid) => forge.get(iid)))).filter((m) =>
    below.has(m.target_branch),
  );
}

function parentOf(stack: Stack, layer: MR): MR | null {
  return (
    stack.layers.find((l) => l.source_branch === layer.target_branch && l.iid !== layer.iid) ?? null
  );
}

/** The layer and the layers below it, bottom first. */
function ancestry(stack: Stack, layer: MR): MR[] {
  const chain = [layer];
  for (let p = parentOf(stack, layer); p && !chain.includes(p); p = parentOf(stack, p)) {
    chain.unshift(p);
  }
  return chain;
}

/** The newest head of `parent` that `branch` still carries, which is where its own commits start. */
async function forkPoint(forge: Forge, parent: MR, branch: string): Promise<string | null> {
  const heads = [parent.sha, ...(await forge.heads(parent.iid))].filter(
    (h): h is string => h != null && h !== "",
  );
  for (const head of heads) {
    // oxlint-disable-next-line no-await-in-loop
    if (await isAncestor(head, `origin/${branch}`)) {
      return head;
    }
  }
  return null;
}

/** The commits among `shas` that `head` contains. */
async function heldBy(head: string, shas: string[]): Promise<string[]> {
  const held = await Promise.all(shas.map((s) => isAncestor(s, head)));
  return shas.filter((_, i) => held[i]);
}

/** The commits a merged MR's merge added to its target. */
const landings = (merged: MR) =>
  [merged.merge_commit_sha, merged.squash_commit_sha].filter(
    (s): s is string => s != null && s !== "",
  );

// GitLab retargets a child to the trunk when its parent's branch is deleted on merge, which
// hides the parent. The oldest commit the child has past the trunk belongs to it.
async function mergedParent(
  forge: Forge,
  trunk: string,
  layer: MR,
  head = `origin/${layer.source_branch}`,
): Promise<MR | null> {
  const landed = [`origin/${trunk}`];
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop
    const [oldest] = (await must(["rev-list", "--reverse", head, "--not", ...landed])).split("\n");
    if (oldest == null || oldest === "") {
      return null;
    }
    // oxlint-disable-next-line no-await-in-loop
    const found = (await forge.byCommit(oldest)).find(
      (m) => m.iid !== layer.iid && m.state === "merged",
    );
    if (!found) {
      return null;
    }
    // oxlint-disable-next-line no-await-in-loop
    const parent = await forge.get(found.iid);
    // A head rebased onto a trunk newer than origin/<trunk> holds the parent's merge or squash
    // commit. Its commits past that one are its own.
    const results = landings(parent).filter((s) => !landed.includes(s));
    // oxlint-disable-next-line no-await-in-loop
    const held = await heldBy(head, results);
    if (held.length === 0) {
      return parent;
    }
    landed.push(...held);
  }
}

// 200 lookups can take four minutes, and a push hook that reaches its ten-minute timeout lets the
// push through.
const LOOKUP_LIMIT = 200;
const LOOKUPS_AT_ONCE = 8;

/** The MR's target on origin. Throws when the local copy is missing or out of date. */
async function targetOnOrigin(forge: Forge, trunk: string, layer: MR): Promise<string> {
  const target = await must(["rev-parse", "--verify", `origin/${layer.target_branch}`]);
  // The trunk is never rewritten, so an old copy only makes the diff look larger.
  if (
    layer.target_branch !== trunk &&
    (await forge.bySource(layer.target_branch))?.sha !== target
  ) {
    throw new Error(`origin/${layer.target_branch} is not known to be current`);
  }
  return target;
}

/** The merged MR whose changes the layer's diff would show, if any. Throws when it can't tell. */
async function shownParent(
  forge: Forge,
  trunk: string,
  layer: MR,
  head: string,
): Promise<MR | null> {
  const target = await targetOnOrigin(forge, trunk, layer);
  const range = await must(["rev-list", "--reverse", head, "--not", target, `origin/${trunk}`]);
  let queue = range.split("\n").filter((c) => c !== "");
  const seen = new Set([layer.iid]);
  for (let looked = 0; queue.length > 0; looked += LOOKUPS_AT_ONCE) {
    if (looked >= LOOKUP_LIMIT) {
      throw new Error(`${queue.length} commits are left after ${looked} lookups`);
    }
    const batch = queue.slice(0, LOOKUPS_AT_ONCE);
    queue = queue.slice(LOOKUPS_AT_ONCE);
    // oxlint-disable-next-line no-await-in-loop
    const links = await Promise.all(batch.map((sha) => linkedTo(forge, sha)));
    for (const { iid, state } of links.flat()) {
      if (state !== "merged" || seen.has(iid)) {
        continue;
      }
      seen.add(iid);
      // oxlint-disable-next-line no-await-in-loop
      const parent = await forge.get(iid);
      // oxlint-disable-next-line no-await-in-loop
      const held = await heldBy(head, landings(parent));
      // A trunk commit is outside the diff only when the target holds it too. An MR that merged
      // within the stack is part of the layer's own changes.
      const viaTrunk = layer.target_branch !== trunk && parent.target_branch === trunk;
      // oxlint-disable-next-line no-await-in-loop
      const covering = viaTrunk ? await heldBy(target, held) : held;
      if (covering.length === 0) {
        return parent;
      }
      // Everything the parent's head contains reached the trunk with it.
      if (parent.target_branch === trunk && parent.sha != null) {
        // oxlint-disable-next-line no-await-in-loop
        queue = await outside(parent.sha, queue);
      }
    }
  }
  return null;
}

/** The commits among `shas` that `head` doesn't contain, all of them when `head` isn't local. */
async function outside(head: string, shas: string[]): Promise<string[]> {
  const r = await git(["rev-list", ...shas, "--not", head]);
  const left = new Set(r.out.split("\n"));
  return r.ok ? shas.filter((s) => left.has(s)) : shas;
}

/** The MRs whose diff includes this commit, none when GitLab has never seen it. */
async function linkedTo(forge: Forge, sha: string): Promise<{ iid: number; state: string }[]> {
  try {
    return await forge.byCommit(sha);
  } catch (error) {
    if (errorText(error).includes("404 Commit Not Found")) {
      return [];
    }
    throw error;
  }
}

/** The open MR from `branch` and the merged MR whose changes pushing `head` would show in it, if any. */
export async function carriedMerge(
  forge: Forge,
  trunk: string,
  branch: string,
  head: string,
): Promise<{ iid: number; parent: number } | null> {
  const mr = await forge.bySource(branch);
  if (mr?.state !== "opened") {
    return null;
  }
  const carried = await mergedParent(forge, trunk, mr, head);
  if (carried == null) {
    return null;
  }
  const parent = await shownParent(forge, trunk, mr, head).catch(() => carried);
  return parent ? { iid: mr.iid, parent: parent.iid } : null;
}

async function worktreeOf(branch: string): Promise<string | null> {
  for (const block of (await must(["worktree", "list", "--porcelain"])).split("\n\n")) {
    const lines = block.split("\n");
    if (lines.includes(`branch refs/heads/${branch}`)) {
      return lines[0]?.replace(/^worktree /, "") ?? null;
    }
  }
  return null;
}

interface Rebase {
  branch: string;
  onto: string;
  upstream: string;
  /** The commit whose history is replayed: the local branch when it is ahead of origin. */
  source?: string;
}

/**
 * Replay the commits in `upstream..branch` onto `onto` with `git merge-tree` and `git commit-tree`,
 * which need no worktree. Commits that become empty are dropped, as `git rebase` does. Returns
 * the new head, or null on a conflict.
 */
async function replay({
  branch,
  onto,
  upstream,
  source = `origin/${branch}`,
}: Rebase): Promise<string | null> {
  const range = await must(["rev-list", "--reverse", "--no-merges", `${upstream}..${source}`]);
  let tip = await must(["rev-parse", onto]);
  for (const commit of range.split("\n").filter((c) => c !== "")) {
    // oxlint-disable-next-line no-await-in-loop
    const merged = await git([
      "merge-tree",
      "--write-tree",
      `--merge-base=${commit}^`,
      tip,
      commit,
    ]);
    if (!merged.ok) {
      return null;
    }
    const [tree = ""] = merged.out.split("\n");
    // oxlint-disable-next-line no-await-in-loop
    if (tree === (await must(["rev-parse", `${tip}^{tree}`]))) {
      continue;
    }
    // oxlint-disable-next-line no-await-in-loop
    const meta = await must(["log", "-1", "--format=%an%x00%ae%x00%aI%x00%B", commit]);
    const [name = "", email = "", date = "", message = ""] = meta.split("\0");
    const env = {
      ...process.env,
      GIT_AUTHOR_NAME: name,
      GIT_AUTHOR_EMAIL: email,
      GIT_AUTHOR_DATE: date,
    };
    const body = Buffer.from(message);
    const created = $`git commit-tree ${tree} -p ${tip} -F - < ${body}`.env(env).quiet();
    // oxlint-disable-next-line no-await-in-loop
    tip = (await created.text()).trim();
  }
  return tip;
}

/** Replay the branch, push it with a lease, and move any local copy that matched origin. False on conflict. */
async function rebase(target: Rebase, log: Log): Promise<boolean> {
  const { branch, onto, upstream } = target;
  const before = await must(["rev-parse", `origin/${branch}`]);
  const dir = await worktreeOf(branch);
  if (dir != null && (await must(["status", "--porcelain"], dir)) !== "") {
    throw new Error(`${dir} has uncommitted changes`);
  }
  // Local commits not pushed yet, such as a review fix, ride along instead of being dropped.
  const local = (await git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`])).out;
  const ahead = local !== "" && local !== before && (await isAncestor(before, local));
  const after = await replay({ ...target, source: ahead ? local : `origin/${branch}` });
  if (after == null) {
    log({ event: "conflict", branch, onto, upstream, worktree: dir });
    return false;
  }
  const lease = `--force-with-lease=refs/heads/${branch}:${before}`;
  await must(["push", "--quiet", lease, "origin", `${after}:refs/heads/${branch}`]);
  if (local === before || ahead) {
    await (dir == null
      ? must(["update-ref", `refs/heads/${branch}`, after, local])
      : must(["reset", "--quiet", "--keep", after], dir));
  }
  log({ event: "rebased", branch, onto, from: before, to: after });
  return true;
}

/**
 * Point each open layer at the nearest open layer below it, or the trunk, and rebase it onto
 * that branch when the layer below changed under it. A layer that is only behind the trunk is
 * left alone. False when a rebase stops on a conflict.
 */
export async function restack(forge: Forge, stack: Stack, log: Log): Promise<boolean> {
  await must(["fetch", "--quiet", "--prune", "origin"]);
  const bases = new Map<number, string>();
  for (const layer of stack.layers) {
    const parent = parentOf(stack, layer);
    const below = parent == null ? stack.trunk : (bases.get(parent.iid) ?? stack.trunk);
    const base = parent?.state === "opened" ? parent.source_branch : below;
    bases.set(layer.iid, base);
    if (layer.state === "merged") {
      continue;
    }
    if (layer.state !== "opened") {
      throw new Error(`!${layer.iid} is ${layer.state}`);
    }
    // oxlint-disable-next-line no-await-in-loop
    if (!(await restackLayer(forge, { layer, parent, base, trunk: stack.trunk }, log))) {
      return false;
    }
  }
  const merged = stack.layers.filter((l) => l.state === "merged").map((l) => l.source_branch);
  await Promise.all(merged.map((branch) => deleteMerged(forge, branch, log)));
  return true;
}

async function deleteMerged(forge: Forge, branch: string, log: Log): Promise<void> {
  const exists = (await git(["rev-parse", "--verify", "--quiet", `origin/${branch}`])).ok;
  if (!exists || (await forge.byTarget(branch)).length > 0) {
    return;
  }
  await must(["push", "--quiet", "origin", "--delete", branch]);
  log({ event: "deleted", branch });
}

interface Layer {
  layer: MR;
  parent: MR | null;
  base: string;
  trunk: string;
}

async function restackLayer(
  forge: Forge,
  { layer, parent, base, trunk }: Layer,
  log: Log,
): Promise<boolean> {
  const branch = layer.source_branch;
  let changed = false;
  if (!(await isAncestor(`origin/${base}`, `origin/${branch}`))) {
    const below = parent ?? (await mergedParent(forge, trunk, layer));
    const upstream = below ? await forkPoint(forge, below, branch) : null;
    if (upstream != null) {
      if (!(await rebase({ branch, onto: `origin/${base}`, upstream }, log))) {
        return false;
      }
      changed = true;
    }
  }
  if (layer.target_branch !== base) {
    await forge.retarget(layer.iid, base);
    log({ event: "retargeted", iid: layer.iid, from: layer.target_branch, to: base });
    changed = true;
  }
  const reviewers = (layer.reviewers ?? []).map((r) => `@${r.username}`);
  // A retarget resets approvals, and so can a push, which leaves reviewers who already looked.
  if (changed && reviewers.length > 0) {
    const error = await forge.note(layer.iid, `/request_review ${reviewers.join(" ")}`).then(
      () => null,
      (error_: unknown) => errorText(error_),
    );
    log({ event: "rerequested", iid: layer.iid, reviewers, error });
  }
  return true;
}

export interface LandOptions {
  squash: boolean;
  intervalMs: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Merge every layer up to and including `top`, bottom first. Only the bottom layer is armed,
 * since auto-merge on a higher layer would merge it into its parent's branch. Returns the exit
 * code: 0 once all have merged, 1 when the caller has to act.
 */
export async function land(
  forge: Forge,
  top: number,
  opts: LandOptions,
  log: Log,
): Promise<number> {
  const sleep = opts.sleep ?? Bun.sleep;
  let last = "";
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop
    const start = await forge.get(top);
    // oxlint-disable-next-line no-await-in-loop
    const stack = await discover(forge, start);
    const upTo = ancestry(stack, start);
    const closed = upTo.find((l) => l.state === "closed");
    if (closed) {
      log({ event: "closed", iid: closed.iid });
      return 1;
    }
    const next = upTo.find((l) => l.state === "opened");
    if (!next) {
      log({ event: "done", top });
      return 0;
    }
    // oxlint-disable-next-line no-await-in-loop
    if (!(await restack(forge, stack, log))) {
      return 1;
    }
    // oxlint-disable-next-line no-await-in-loop
    const bottom = await forge.get(next.iid);
    const pipeline =
      bottom.head_pipeline?.sha === bottom.sha ? (bottom.head_pipeline?.status ?? null) : null;
    if (pipeline === "failed") {
      log({ event: "failing", iid: bottom.iid, pipeline: bottom.head_pipeline?.id });
      return 1;
    }
    const armed = bottom.auto_merge_enabled ?? bottom.merge_when_pipeline_succeeds ?? false;
    let armError: string | null = null;
    if (!armed && !bottom.draft) {
      // oxlint-disable-next-line no-await-in-loop
      armError = await forge.arm(bottom.iid, opts.squash).then(
        () => null,
        (error: unknown) => errorText(error),
      );
    }
    const state = {
      event: "waiting",
      iid: bottom.iid,
      status: bottom.detailed_merge_status,
      pipeline,
      armed: armed || (armError == null && !bottom.draft),
      arm_error: armError,
    };
    if (JSON.stringify(state) !== last) {
      log(state);
    }
    last = JSON.stringify(state);
    // oxlint-disable-next-line no-await-in-loop
    await sleep(opts.intervalMs);
  }
}

export async function layerStatus(forge: Forge, stack: Stack): Promise<JsonObject[]> {
  await git(["fetch", "--quiet", "origin"]);
  return Promise.all(
    stack.layers.map(async (l) => ({
      iid: l.iid,
      branch: l.source_branch,
      target: l.target_branch,
      state: l.state,
      draft: l.draft,
      status: l.detailed_merge_status,
      pipeline: l.head_pipeline?.status ?? null,
      auto_merge: l.auto_merge_enabled ?? l.merge_when_pipeline_succeeds ?? false,
      on_target:
        l.state === "opened"
          ? await isAncestor(`origin/${l.target_branch}`, `origin/${l.source_branch}`)
          : null,
      merged_parent:
        l.state === "opened" ? ((await mergedParent(forge, stack.trunk, l))?.iid ?? null) : null,
    })),
  );
}

async function resolve(forge: Forge, ref: string | undefined): Promise<MR> {
  if (ref != null && /^!?\d+$/.test(ref)) {
    return forge.get(Number(ref.replace("!", "")));
  }
  const branch = ref ?? (await must(["branch", "--show-current"]));
  const mr = await forge.bySource(branch);
  if (!mr) {
    throw new Error(`No MR from ${branch}`);
  }
  return mr;
}

const print: Log = (event) => {
  console.log(JSON.stringify(event));
};

function seconds(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new InvalidArgumentError("Expected a positive number of seconds.");
  }
  return n;
}

export const program = new Command("stack").description(
  "Read, restack, and land a stack of GitLab MRs.",
);

program
  .command("status", { isDefault: true })
  .argument("[ref]", "Any layer's MR iid or branch (default: current branch)")
  .action(async (ref) => {
    const forge = glabForge();
    for (const line of await layerStatus(forge, await discover(forge, await resolve(forge, ref)))) {
      print(line);
    }
  });

program
  .command("restack")
  .argument("[ref]", "Any layer's MR iid or branch (default: current branch)")
  .action(async (ref) => {
    const forge = glabForge();
    process.exitCode = (await restack(
      forge,
      await discover(forge, await resolve(forge, ref)),
      print,
    ))
      ? 0
      : 1;
  });

program
  .command("land")
  .argument("[ref]", "The top layer to merge (default: current branch)")
  .option("--squash", "Squash each layer when it merges", false)
  .option("--interval <seconds>", "Seconds between polls", seconds, 60)
  .action(async (ref, flags) => {
    const forge = glabForge();
    const top = await resolve(forge, ref);
    process.exitCode = await land(
      forge,
      top.iid,
      { squash: flags.squash, intervalMs: flags.interval * 1000 },
      print,
    );
  });

if (import.meta.main) {
  try {
    await program.parseAsync();
  } catch (error) {
    console.error(errorText(error));
    process.exit(1);
  }
}
