#!/usr/bin/env bun
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { Command } from "@commander-js/extra-typings";

export type Host = { kind: "rex"; block: string } | { kind: "none" };

export function sessionHost(env: Record<string, string | undefined> = process.env): Host {
  const block = env.REX_BLOCK;
  if (block != null && block !== "") {
    return { kind: "rex", block };
  }
  return { kind: "none" };
}

export const apps = ["hunk", "plannotator"] as const;
export type App = (typeof apps)[number];

export function isApp(value: string): value is App {
  return (apps as readonly string[]).includes(value);
}

export interface RexReview {
  base?: string | undefined;
  batch?: boolean;
  app?: App | undefined;
  doc?: string | undefined;
}

// A document always opens in plannotator-tui. Only Hunk has a live mode.
export function rexReviewArgs(block: string, review: RexReview = {}): string[] {
  const args = ["do", "review_changes", `block=${block}`];
  if (review.doc != null) {
    return [...args, `doc=${resolve(review.doc)}`];
  }
  if (review.base != null && review.base !== "") {
    args.push(`base=${review.base}`);
  }
  if (review.app !== "hunk") {
    return args;
  }
  return [...args, "app=hunk", `mode=${review.batch === true ? "batch" : "live"}`];
}

export const CLOSED = "[review: closed]";

// The reviewer pane appends one line per note here and a closed line last.
export function eventsPath(block: string, home = homedir()): string {
  return join(home, ".local", "state", "rex-review", "blocks", `${block}.events`);
}

type Read = { missing: true } | { missing: false; offset: number; lines: string[] };

// Whole lines written since `offset`. A shorter file is a new review's, read from the top.
async function readFrom(path: string, offset: number): Promise<Read> {
  const file = Bun.file(path);
  if (!(await file.exists())) {
    return { missing: true };
  }
  const start = file.size < offset ? 0 : offset;
  const bytes = await file.slice(start).bytes();
  // A partial last line waits for the rest of its write.
  const end = bytes.lastIndexOf(0x0a) + 1;
  const text = new TextDecoder().decode(bytes.subarray(0, end));
  return {
    missing: false,
    offset: start + end,
    lines: text.split("\n").filter((l) => l.trim() !== ""),
  };
}

// Prints lines appended after the call until a closed line. A missing file
// means no review is open, after a grace period for one that is opening.
export async function tailEvents(
  path: string,
  emit: (line: string) => void,
  { pollMs = 200, graceMs = 5000 } = {},
): Promise<void> {
  const file = Bun.file(path);
  const exists = await file.exists();
  if (exists && ((await file.text()).trimEnd().split("\n").at(-1) ?? "").startsWith(CLOSED)) {
    emit(CLOSED);
    return;
  }
  let offset = exists ? file.size : 0;
  let seen = exists;
  const deadline = Date.now() + graceMs;
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- each read starts where the last ended.
    const read = await readFrom(path, offset);
    if (read.missing && (seen || Date.now() >= deadline)) {
      emit(CLOSED);
      return;
    }
    if (!read.missing) {
      seen = true;
      offset = read.offset;
      const closed = read.lines.findIndex((line) => line.startsWith(CLOSED));
      for (const line of closed === -1 ? read.lines : read.lines.slice(0, closed + 1)) {
        emit(line);
      }
      if (closed !== -1) {
        return;
      }
    }
    // oxlint-disable-next-line no-await-in-loop -- polling waits between reads.
    await Bun.sleep(pollMs);
  }
}

function rexOpen(block: string, review: RexReview): void {
  const result = Bun.spawnSync(["rex", ...rexReviewArgs(block, review)], {
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.exitCode !== 0) {
    process.exit(1);
  }
  const surface = review.doc == null && review.app === "hunk" ? "Hunk" : "plannotator-tui";
  console.log(`opened ${surface} beside ${block}`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const openCmd = new Command("open")
  .description("Open a review surface beside this block, or both with --diff and --doc")
  .option("--diff", "Review the working diff")
  .option("--doc <file>", "Review this file")
  .option("--base <ref>", "Review <base>..HEAD instead of the working diff")
  .option("--batch", "Hold notes for Send instead of delivering each to `watch`")
  .option("--app <app>", `The app that shows the diff: ${apps.join(" or ")}`)
  .action(async (flags, cmd) => {
    if (!flags.diff && flags.doc == null) {
      cmd.help({ error: true });
    }
    const host = sessionHost();
    if (host.kind === "none") {
      fail("no Rex block: run the browser gate");
    }
    const doc = flags.doc;
    if (doc != null && !(await Bun.file(doc).exists())) {
      fail(`no such file: ${doc}`);
    }
    const { app } = flags;
    if (app != null && !isApp(app)) {
      fail(`--app must be ${apps.join(" or ")}`);
    }
    if (flags.diff) {
      rexOpen(host.block, { base: flags.base, batch: flags.batch === true, app: app ?? undefined });
    }
    if (doc != null) {
      rexOpen(host.block, { doc });
    }
    process.exit(0);
  });

const watchCmd = new Command("watch")
  .description("Print each review note as Ben saves it until the review closes")
  .action(async () => {
    const host = sessionHost();
    if (host.kind !== "rex") {
      fail("watch needs a Rex block");
    }
    // Each stdout line is one Monitor event.
    await tailEvents(eventsPath(host.block), (line) => {
      console.log(line);
    });
    process.exit(0);
  });

export const program = new Command("attention")
  .addCommand(openCmd)
  .addCommand(watchCmd)
  .action(() => {
    program.help({ error: true });
  });

if (import.meta.main) {
  await program.parseAsync();
}
