import { homedir } from "node:os";
import { join } from "node:path";
import { Command } from "@commander-js/extra-typings";
import { parse as parseToml } from "smol-toml";
import { table } from "table";
import { z } from "zod";
import { DispatchError } from "./record";
import type { RexSession } from "./record";
import { decode } from "./required";

interface Result {
  code: number;
  stdout: string;
  stderr: string;
}

export type RexRunner = (argv: readonly string[]) => Promise<Result>;

export interface LiveSession {
  id: string;
  label: string;
  tabs: string[];
  cwds: string[];
}

const SessionsFileSchema = z.object({
  session: z
    .array(
      z.object({
        name: z.string(),
        path: z.string().optional(),
        description: z.string().optional(),
        order: z.number().int().optional(),
      }),
    )
    .default([]),
});

export function defaultSessionsFile(): string {
  return join(homedir(), ".config", "rex", "sessions.toml");
}

export interface Descriptions {
  descriptions: Map<string, string>;
  orders: Map<string, number>;
  warning?: string;
}

export function parseDescriptions(text: string): Descriptions {
  try {
    const parsed = SessionsFileSchema.parse(parseToml(text));
    const descriptions = new Map<string, string>();
    const orders = new Map<string, number>();
    for (const entry of parsed.session) {
      if (entry.description != null) {
        descriptions.set(entry.name, entry.description);
      }
      if (entry.order != null) {
        orders.set(entry.name, entry.order);
      }
    }
    return { descriptions, orders };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      descriptions: new Map(),
      orders: new Map(),
      warning: `ignoring malformed sessions file: ${reason}`,
    };
  }
}

export async function loadDescriptions(file: string): Promise<Descriptions> {
  const handle = Bun.file(file);
  if (!(await handle.exists())) {
    return { descriptions: new Map(), orders: new Map() };
  }
  return parseDescriptions(await handle.text());
}

/** Sessions with an `order` first, ascending, then the rest in Rex's order. */
export function sortSessions(
  sessions: readonly LiveSession[],
  orders: ReadonlyMap<string, number>,
): LiveSession[] {
  const rank = (s: LiveSession) => orders.get(s.label) ?? Number.MAX_SAFE_INTEGER;
  return sessions.toSorted((a, b) => rank(a) - rank(b));
}

export async function applyOrder(
  run: RexRunner,
  server: string | undefined,
  sorted: readonly LiveSession[],
  orders: ReadonlyMap<string, number>,
): Promise<void> {
  const ordered = sorted.filter((s) => orders.has(s.label));
  for (const [index, session] of ordered.entries()) {
    const argv = ["session", "move", session.id, "--index", String(index + 1)];
    // oxlint-disable-next-line no-await-in-loop -- each index assumes the earlier moves finished.
    const result = await run(["rex", ...(server == null ? [] : ["-S", server]), ...argv]);
    if (result.code !== 0) {
      throw new Error(`rex session move ${session.label} failed: ${result.stderr.trim()}`);
    }
  }
}

const SessionListSchema = z.object({
  sessions: z.array(z.object({ session_id: z.string(), label: z.string() })),
});
const SessionViewSchema = z.object({
  windows: z
    .array(
      z.object({
        label: z.string().optional(),
        layers: z
          .array(z.object({ blocks: z.array(z.object({ block_id: z.string() })).default([]) }))
          .default([]),
      }),
    )
    .default([]),
});
const ProcessSchema = z.object({
  foreground: z.object({ cwd: z.string().optional() }).nullish(),
});
const PwdSchema = z.object({ pwd: z.string().optional() });

export class HostUnreachableError extends Error {
  override name = "HostUnreachableError";
}

async function rexJson<T>(
  run: RexRunner,
  server: string | undefined,
  args: string[],
  schema: z.ZodType<T>,
): Promise<T> {
  const result = await run(["rex", ...(server == null ? [] : ["-S", server]), ...args]);
  const reason = result.stderr.trim();
  if (result.code !== 0) {
    throw new Error(reason === "" ? `rex ${args[0]} failed` : reason);
  }
  return schema.parse(JSON.parse(result.stdout));
}

async function blockCwd(
  run: RexRunner,
  server: string | undefined,
  id: string,
): Promise<string | undefined> {
  try {
    const proc = await rexJson(run, server, ["block", "call", "-b", id, "process"], ProcessSchema);
    if (proc.foreground?.cwd != null) {
      return proc.foreground.cwd;
    }
    return (await rexJson(run, server, ["block", "call", "-b", id, "pwd"], PwdSchema)).pwd;
  } catch {
    // A block without a process has no directory to report.
    return undefined;
  }
}

export async function listLiveSessions(run: RexRunner, server?: string): Promise<LiveSession[]> {
  let list: z.infer<typeof SessionListSchema>;
  try {
    list = await rexJson(run, server, ["ls", "--json"], SessionListSchema);
  } catch (error) {
    if (server != null) {
      throw new HostUnreachableError(server);
    }
    throw error;
  }
  return Promise.all(
    list.sessions.map(async (session) => {
      const view = await rexJson(
        run,
        server,
        ["api", "call", "-s", session.session_id, "session.view"],
        SessionViewSchema,
      );
      const ids = view.windows.flatMap((w) =>
        w.layers.flatMap((l) => l.blocks.map((b) => b.block_id)),
      );
      const cwds = await Promise.all(ids.map((id) => blockCwd(run, server, id)));
      return {
        id: session.session_id,
        label: session.label,
        tabs: view.windows.flatMap((w) => w.label ?? []),
        cwds: [...new Set(cwds.flatMap((c) => c ?? []))],
      };
    }),
  );
}

export function renderSessions(
  sessions: readonly LiveSession[],
  descriptions: ReadonlyMap<string, string>,
): string {
  const rows = [
    ["SESSION", "TABS", "CWDS", "DESCRIPTION"],
    ...sessions.map((s) => [
      s.label,
      s.tabs.join(", "),
      s.cwds.join("\n"),
      descriptions.get(s.label) ?? "",
    ]),
  ];
  return `${table(rows, { drawHorizontalLine: () => false }).trimEnd()}\n`;
}

const BlockSessionSchema = z.object({ session_id: z.string().min(1) });
const InspectedSessionSchema = z.object({ session_id: z.string().min(1), label: z.string() });
const REX_ID = /^(?:session|window|block):/;

export type ResolveSession = (
  run: RexRunner,
  server: readonly string[],
  session: string,
) => Promise<RexSession>;

// The launch creates a session for a label that matches none. An unknown ID
// fails here instead, before any worktree exists.
export const resolveRexSession: ResolveSession = async (run, server, session) => {
  const inspected = await run(["rex", ...server, "session", "inspect", session, "--json"]);
  if (inspected.code === 0) {
    const found = decode(InspectedSessionSchema, inspected, "rex session inspect", null);
    return { id: found.session_id, label: found.label, created: false };
  }
  const listed = await run(["rex", ...server, "ls", "--json"]);
  if (listed.code !== 0) {
    const reason = listed.stderr.trim();
    throw new DispatchError(reason === "" ? "rex ls failed" : reason, null);
  }
  const match = decode(SessionListSchema, listed, "rex ls", null).sessions.find(
    (s) => s.session_id === session || s.label === session,
  );
  if (match != null) {
    return { id: match.session_id, label: match.label, created: false };
  }
  if (REX_ID.test(session)) {
    const reason = inspected.stderr.trim();
    throw new DispatchError(reason === "" ? `session ${session} not found` : reason, null);
  }
  return { id: null, label: session, created: true };
};

// Rex no longer sets REX_SESSION in new terminals. A closed pane's block is
// gone, and REX_SESSION is then the only record of its session. A block ID
// works as `-s`, which keeps an inherited REX_BLOCK from scoping the lookup.
export async function currentSession(
  env: Readonly<Record<string, string | undefined>>,
  run: RexRunner,
): Promise<string | undefined> {
  const fallback = env.REX_SESSION === "" ? undefined : env.REX_SESSION;
  const block = env.REX_BLOCK ?? "";
  if (block === "") {
    return fallback;
  }
  try {
    const inspected = await rexJson(
      run,
      undefined,
      ["block", "inspect", "-s", block, block, "--json"],
      BlockSessionSchema,
    );
    return inspected.session_id;
  } catch {
    return fallback;
  }
}

export function createSessionsCommand(run: RexRunner): Command {
  return new Command("sessions")
    .description("List live Rex sessions with their tabs, directories, and descriptions.")
    .option("--host <label>", "list this saved host's sessions instead (`rex hosts list`)")
    .option("--sessions-file <file>", "descriptions file", defaultSessionsFile())
    .option("--apply-order", "move sessions with an `order` to the top of Rex's session list")
    .action(async (options) => {
      let live: LiveSession[];
      try {
        live = await listLiveSessions(run, options.host);
      } catch (error) {
        if (error instanceof HostUnreachableError) {
          process.stderr.write(`host \`${error.message}\` is unreachable\n`);
        } else {
          process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        }
        process.exit(1);
      }
      const { descriptions, orders, warning } = await loadDescriptions(options.sessionsFile);
      if (warning != null) {
        process.stderr.write(`warning: ${warning}\n`);
      }
      const sessions = sortSessions(live, orders);
      if (options.applyOrder) {
        await applyOrder(run, options.host, sessions, orders);
      }
      process.stdout.write(renderSessions(sessions, descriptions));
    });
}
