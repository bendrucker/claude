// The body already on a PR, read through the CLI the command uses. An edit is
// denied only for exceeding a limit that body is under, so Ben's own longer
// text on the PR doesn't force Claude to cut it.

import { z } from "zod";
import { VIEW_VERBS, viewCommand } from "./resolve-body";

const TIMEOUT_MS = 10_000;

const OUTPUT = {
  gh: {
    flags: ["--json", "body"],
    schema: z.object({ body: z.string() }).transform((pr) => pr.body),
  },
  glab: {
    flags: ["--output", "json"],
    schema: z
      .object({ description: z.string().nullable() })
      .transform((mr) => mr.description ?? ""),
  },
} as const;

async function view(cli: keyof typeof OUTPUT, argv: string[], cwd: string): Promise<string | null> {
  const output = OUTPUT[cli];
  try {
    const proc = Bun.spawn([...argv, ...output.flags], {
      cwd,
      // Bun.spawn otherwise passes the env as it was at startup.
      env: process.env,
      stdout: "pipe",
      stderr: "ignore",
      timeout: TIMEOUT_MS,
    });
    const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    if (code !== 0) {
      return null;
    }
    return output.schema.safeParse(JSON.parse(stdout)).data ?? null;
  } catch {
    // A missing CLI, an unparsable reply, or a timeout means the edit is
    // checked against the default limits.
    return null;
  }
}

/** The body the PR command is about to replace, or null for a create or an unreadable PR. */
export async function currentBody(command: string, cwd: string): Promise<string | null> {
  const target = viewCommand(command);
  return target === null ? null : view(target.cli, target.argv, cwd);
}

/** The CLI that reads PRs for a remote URL: glab for a GitLab host, gh otherwise. */
export function remoteCli(remote: string | null): keyof typeof OUTPUT {
  return remote !== null && /gitlab/i.test(remoteHost(remote)) ? "glab" : "gh";
}

// The host of a URL remote, or of an scp-style one (`git@host:path`).
function remoteHost(remote: string): string {
  const url = URL.canParse(remote) ? new URL(remote).hostname : "";
  return url === "" ? (/^(?:[^@/]+@)?([^:/]+):/.exec(remote)?.[1] ?? "") : url;
}

async function originUrl(cwd: string): Promise<string | null> {
  const origin = await Bun.$`git remote get-url origin`.cwd(cwd).quiet().nothrow();
  return origin.exitCode === 0 ? origin.text().trim() : null;
}

/** The body of the PR for the branch checked out in `cwd`, or null with none. */
export async function branchBody(cwd: string): Promise<string | null> {
  const cli = remoteCli(await originUrl(cwd).catch(() => null));
  return view(cli, VIEW_VERBS[cli], cwd);
}
