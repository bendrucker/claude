import { judge } from "./scaffold";
import type { Verdict } from "./scaffold";

/** One `tools.Bash` call in a Code Mode cell: its command when written as a plain literal, else null. */
export interface CellCall {
  command: string | null;
  escape: boolean;
}

/** The index just past the string literal that opens at `start`, or -1 when it never closes. */
function skipString(code: string, start: number): number {
  const quote = code.charAt(start);
  for (let i = start + 1; i < code.length; i++) {
    const char = code.charAt(i);
    if (char === "\\") {
      i++;
    } else if (char === quote) {
      return i + 1;
    }
  }
  return -1;
}

/** The index just past the `}` that closes the `{` at `start`, skipping string literals, or -1. */
function skipObject(code: string, start: number): number {
  let depth = 0;
  for (let i = start; i < code.length; i++) {
    const char = code.charAt(i);
    if (char === "'" || char === '"' || char === "`") {
      const end = skipString(code, i);
      if (end === -1) {
        return -1;
      }
      i = end - 1;
    } else if (char === "{") {
      depth++;
    } else if (char === "}" && --depth === 0) {
      return i + 1;
    }
  }
  return -1;
}

/** The literal value at the start of `text`, or null for an expression or a template with `${`. */
function literal(text: string): string | null {
  const end = skipString(text, 0);
  if (!"'\"`".includes(text.charAt(0)) || end === -1) {
    return null;
  }
  const body = text.slice(1, end - 1);
  if (text.startsWith("`") && body.includes("${")) {
    return null;
  }
  return body.replaceAll(/\\(.)/gs, (_, char: string) => (char === "n" ? "\n" : char));
}

const CALL = /\btools\.Bash\s*\(\s*\{/g;
const COMMAND = /(?:^|[{,]\s*)command\s*:\s*/;
const ESCAPE = /\bdangerouslyDisableSandbox\s*:\s*true\b/;

/**
 * The `tools.Bash` calls a cell's script makes with an object literal. A call
 * whose input is built elsewhere is not found, and one whose command is
 * computed carries a null command.
 */
export function cellCalls(code: string): CellCall[] {
  const calls: CellCall[] = [];
  for (const match of code.matchAll(CALL)) {
    const open = match.index + match[0].length - 1;
    const end = skipObject(code, open);
    if (end === -1) {
      continue;
    }
    const body = code.slice(open, end);
    const key = COMMAND.exec(body);
    const command = key === null ? null : literal(body.slice(key.index + key[0].length));
    calls.push({ command, escape: ESCAPE.test(body) });
  }
  return calls;
}

const LISTED = 8;

function entries(patterns: string[]): string {
  const shown = patterns.slice(0, LISTED).map((pattern) => `\`${pattern}\``);
  const rest = patterns.length - shown.length;
  return rest > 0 ? `${shown.join(", ")}, and ${rest} more` : shown.join(", ");
}

/** Shown once per loop, on its first Code Mode cell. */
export function sessionNote(patterns: string[]): string {
  return [
    "Code Mode and the sandbox: auto mode judges a cell as a whole, and refuses a cell that sets `dangerouslyDisableSandbox` far more often than a lone Bash call.",
    `- A command matching \`sandbox.excludedCommands\` (${entries(patterns)}) escapes without the flag when it is the entire command string, with no \`cd\`, \`&&\`, pipe, or redirect. Trim its output in the script.`,
    "- A call that needs the escape goes in its own Bash tool call, outside any cell.",
  ].join("\n");
}

/** The escaping forms of a refused cell's flagged commands. */
export function escaping(calls: CellCall[], patterns: string[], cwd: string | null): string[] {
  return calls
    .flatMap(({ command }) => (command === null ? [] : [judge(command, patterns, cwd)]))
    .filter((verdict): verdict is Extract<Verdict, { escapes: true }> => verdict.escapes)
    .map((verdict) => verdict.command);
}

/** Added to a refused cell that set the flag. */
export function refusalNote(commands: string[]): string {
  const lines = [
    "Auto mode refused that cell as a whole because it sets `dangerouslyDisableSandbox`.",
  ];
  if (commands.length > 0) {
    lines.push(
      "These of its calls match `sandbox.excludedCommands` and escape with the flag off, each as the entire command string:",
      "",
      ...commands.map((command) => `    ${command}`),
      "",
    );
  }
  lines.push(
    "Retry without the flag in the cell. Run a call that still needs the escape as its own Bash tool call.",
  );
  return lines.join("\n");
}
