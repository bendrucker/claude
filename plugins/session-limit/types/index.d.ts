export type SessionLimitAnnounced = Record<
  string,
  { band: number; resetsAt: string; paced?: number }
>;

declare module "claude-code" {
  interface PluginState {
    "session-limit": { announced: SessionLimitAnnounced; muted: boolean };
  }
}
