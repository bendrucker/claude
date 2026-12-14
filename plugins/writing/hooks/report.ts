import type { ValeAlert } from "../detection/vale";
import { formatContext, formatDecision } from "./io";
import type { Decision, HookEvent, SyncHookJSONOutput } from "./io";

export const MAX_REPORTED = 10;

export type Severity = ValeAlert["Severity"];

export interface HookAlert {
  check: string;
  decision: Decision;
  severity: Severity;
  message: string;
  /** Where Vale reported it, as `line:column`. */
  at: string;
}

export function hookAlertOf(alert: ValeAlert, decision: Decision): HookAlert {
  return {
    check: alert.Check,
    decision,
    severity: alert.Severity,
    message: alert.Message,
    at: `${alert.Line}:${alert.Span[0]}`,
  };
}

/** Only an error in prose not yet sent denies. A file is already written, so its errors are context. */
export function decisionOf(severity: Severity, event: HookEvent): Decision {
  return severity === "error" && event === "PreToolUse" ? "deny" : "context";
}

// Suggestions stay out of the hook. They surface only in an ad hoc `writing:scan`, where the model has the budget to judge each one.
type HookSeverity = Exclude<Severity, "suggestion">;
const SEVERITIES: HookSeverity[] = ["error", "warning"];

function isReported(alert: HookAlert): alert is HookAlert & { severity: HookSeverity } {
  return alert.severity !== "suggestion";
}

/** The expectation each severity states, so the level tells the model how sure the check is. */
export const SEVERITY_LEADS: Record<HookSeverity, string> = {
  error: "Errors are high-confidence. Fix each one:",
  warning: "Warnings are likely problems. Fix each one unless it is wrong for this text:",
};

function line(alert: HookAlert): string {
  return `- ${alert.at} ${alert.check}: ${alert.message}`;
}

function render(alerts: HookAlert[], omitted: number, filePath: string | undefined): string {
  const total = alerts.length + omitted;
  const where = filePath === undefined ? "this text" : `\`${filePath}\``;
  const count = total === 1 ? "1 alert" : `${total} alerts`;
  const lines = [`Vale found ${count} in ${where}.`];
  for (const severity of SEVERITIES) {
    const group = alerts.filter((alert) => alert.severity === severity);
    if (group.length === 0) {
      continue;
    }
    lines.push("", SEVERITY_LEADS[severity], ...group.map(line));
  }
  if (omitted > 0) {
    lines.push("", `…and ${omitted} more. Lint the text with Vale to see all.`);
  }
  return lines.join("\n");
}

function rank(alert: HookAlert & { severity: HookSeverity }): number {
  return (alert.decision === "deny" ? 0 : 3) + SEVERITIES.indexOf(alert.severity);
}

/** Every error and warning in one hook output, denying when any alert denies. */
export function report(
  alerts: HookAlert[],
  {
    event,
    filePath,
    limit = MAX_REPORTED,
  }: { event: HookEvent; filePath?: string | undefined; limit?: number },
): { output: SyncHookJSONOutput; decision: Decision; shown: HookAlert[]; text: string } | null {
  const ordered = alerts.filter(isReported).toSorted((a, b) => rank(a) - rank(b));
  if (ordered.length === 0) {
    return null;
  }
  const shown = ordered.slice(0, limit);
  const text = render(shown, ordered.length - shown.length, filePath);
  const decision = ordered[0]?.decision ?? "context";
  const output = decision === "deny" ? formatDecision(text) : formatContext(event, text);
  return { output, decision, shown, text };
}
