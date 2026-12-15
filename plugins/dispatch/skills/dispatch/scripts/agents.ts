import type { Mux } from "./mux";

export const AGENTS = ["claude", "codex"] as const;
export type AgentName = (typeof AGENTS)[number];

export interface Launch {
  name: string;
  prompt: string;
  // An id the agent takes up front, so the ledger can key the session before it starts.
  session: string | null;
}

export interface Agent {
  // The `effective_app` Rex reports in the block's program status.
  app: string;
  muxes: readonly Mux[];
  // Each needs a Claude Code session: its .claude/settings.local.json, the
  // remote launcher's Remote Control, and replies over `SendMessage`.
  settings: boolean;
  host: boolean;
  sender: boolean;
  newSession: () => string | null;
  argv: (launch: Launch) => string[];
}

// The end-of-options marker keeps a prompt that opens with a dash or a frontmatter rule from
// parsing as a flag.
export function claudeArgs(name: string, prompt: string, extra: readonly string[] = []): string[] {
  return ["--name", name, ...extra, "--", prompt];
}

export const ADAPTERS: Readonly<Record<AgentName, Agent>> = {
  claude: {
    app: "claude-code",
    muxes: ["rex", "bg"],
    settings: true,
    host: true,
    sender: true,
    newSession: () => crypto.randomUUID(),
    argv: ({ name, prompt, session }) => [
      "claude",
      ...claudeArgs(name, prompt, session == null ? [] : ["--session-id", session]),
    ],
  },
  // A stub that shows the adapter's shape: a Rex tab or pane running the
  // interactive CLI, with no settings, hosts, or messaging.
  codex: {
    app: "codex",
    muxes: ["rex"],
    settings: false,
    host: false,
    sender: false,
    newSession: () => null,
    argv: ({ prompt }) => ["codex", "--", prompt],
  },
};

// The board and the ledger join on this: the agent's own session id where it
// has one, the background id for a background session, and the name otherwise.
export function agentKey(record: {
  agent: AgentName;
  mux: Mux;
  session: string | null;
  target: string | null;
  name: string;
}): string {
  const id = record.session ?? (record.mux === "bg" ? record.target : null) ?? record.name;
  return `${record.agent}:${id}`;
}
