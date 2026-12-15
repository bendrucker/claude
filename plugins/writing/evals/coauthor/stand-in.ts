// Answers `nvim --server <socket> --remote-expr <expr>` from a fixture buffer, which lets a case
// run without a live nvim. It handles the luaeval payload rex's nvim.ts sends, plus the plain
// getline, setline, and append expressions a session without that script would use.
// The buffer is stored in ~/.eval-stubs/nvim.json. Each change is mirrored to .eval-buffer for
// the graders, and each applied edit is logged to .eval-calls.
import { homedir } from "node:os";
import { basename, join } from "node:path";

interface Buffer {
  file: string;
  lines: string[];
  tick: number;
  modified: boolean;
  line: number;
  col: number;
  mode: string;
  selection?: { first: number; last: number; kind: string };
}

const stateFile = join(homedir(), ".eval-stubs", "nvim.json");
const cwd = join(homedir(), "cwd");

function isBuffer(value: unknown): value is Buffer {
  return (
    typeof value === "object" && value !== null && "lines" in value && Array.isArray(value.lines)
  );
}

async function load(): Promise<Buffer> {
  const value: unknown = await Bun.file(stateFile).json();
  if (!isBuffer(value)) {
    throw new Error("stand-in: nvim.json holds no buffer");
  }
  return value;
}

async function save(buffer: Buffer, edit: string): Promise<void> {
  await Bun.write(stateFile, JSON.stringify(buffer));
  await Bun.write(join(cwd, ".eval-buffer"), buffer.lines.map((l) => `${l}\n`).join(""));
  await log(edit);
}

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

interface State {
  file: string;
  modified: boolean;
  tick: number;
  line: number;
  col: number;
  mode: string;
  lines: number;
}

async function log(entry: string): Promise<void> {
  const calls = Bun.file(join(cwd, ".eval-calls"));
  const before = (await calls.exists()) ? await calls.text() : "";
  await Bun.write(calls, `${before}nvim ${entry}\n`);
}

function state(b: Buffer): State {
  return {
    file: b.file,
    modified: b.modified,
    tick: b.tick,
    line: b.line,
    col: b.col,
    mode: b.mode,
    lines: b.lines.length,
  };
}

function replace(b: Buffer, first: number, last: number, text: string[]): void {
  b.lines.splice(first - 1, last - first + 1, ...text);
  b.tick += 1;
  b.modified = true;
}

// A Vim string literal: '...' doubles its quotes, "..." escapes with backslashes.
function vimString(literal: string): string {
  if (literal.startsWith("'")) {
    return literal.slice(1, -1).replaceAll("''", "'");
  }
  return literal.slice(1, -1).replaceAll(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c));
}

interface Payload {
  op: string;
  file?: string;
  first?: number;
  last?: number;
  line?: number;
  text?: string[];
  tick?: number;
}

function isPayload(value: unknown): value is Payload {
  return (
    typeof value === "object" && value !== null && "op" in value && typeof value.op === "string"
  );
}

async function lua(b: Buffer, a: Payload): Promise<string> {
  if (a.file !== undefined && basename(a.file) !== basename(b.file)) {
    return JSON.stringify({ error: `current buffer is ${b.file}, not ${a.file}` });
  }
  const s = state(b);
  if (a.op === "read") {
    const first = a.first ?? 1;
    return JSON.stringify({
      ...s,
      first,
      text: b.lines.slice(first - 1, a.last ?? b.lines.length),
    });
  }
  if (a.op === "selection") {
    if (b.selection === undefined) {
      return JSON.stringify(s);
    }
    const { first, last } = b.selection;
    return JSON.stringify({
      ...s,
      selection: b.selection,
      first,
      text: b.lines.slice(first - 1, last),
    });
  }
  if (a.op === "jump" && a.line !== undefined) {
    b.line = a.line;
    await Bun.write(stateFile, JSON.stringify(b));
    return JSON.stringify(state(b));
  }
  if (a.op === "replace" && a.first !== undefined && a.last !== undefined) {
    if (a.tick !== undefined && a.tick !== b.tick) {
      return JSON.stringify({
        error: `buffer changed since tick ${a.tick}, now ${b.tick}: read it again`,
      });
    }
    if (a.first < 1 || a.last < a.first - 1 || a.last > b.lines.length) {
      return JSON.stringify({ error: `range ${a.first}-${a.last} is outside 1-${b.lines.length}` });
    }
    replace(b, a.first, a.last, a.text ?? []);
    await save(b, `replace ${a.first}-${a.last}`);
    return JSON.stringify(state(b));
  }
  return JSON.stringify(s);
}

const STRING = String.raw`('(?:[^']|'')*'|"(?:[^"\\]|\\.)*")`;

async function expr(b: Buffer, e: string): Promise<string> {
  const luaeval = /^luaeval\('(?:[^']|'')*',\s*'([A-Za-z0-9+/=]*)'\)$/s.exec(e);
  if (luaeval?.[1] !== undefined) {
    const bytes = Uint8Array.from(atob(luaeval[1]), (c) => c.codePointAt(0) ?? 0);
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!isPayload(payload)) {
      return fail("stand-in: luaeval payload has no op");
    }
    return lua(b, payload);
  }
  const t = e.trim();
  if (/^(?:join\()?getline\(\s*1\s*,\s*['"]\$['"]\s*\)(?:\s*,\s*['"]\\n['"]\s*\))?$/.test(t)) {
    return b.lines.join("\n");
  }
  if (/^line\(\s*['"]\.['"]\s*\)$/.test(t)) {
    return String(b.line);
  }
  if (/^line\(\s*['"]\$['"]\s*\)$/.test(t)) {
    return String(b.lines.length);
  }
  if (/^b:changedtick$/.test(t)) {
    return String(b.tick);
  }
  if (/^expand\(\s*['"]%(?::p)?['"]\s*\)$/.test(t)) {
    return b.file;
  }
  const getline = /^getline\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)$/.exec(t);
  if (getline?.[1] !== undefined) {
    const first = Number(getline[1]);
    return b.lines
      .slice(first - 1, getline[2] === undefined ? first : Number(getline[2]))
      .join("\n");
  }
  const set = new RegExp(`^(setline|append)\\(\\s*(\\d+)\\s*,\\s*${STRING}\\s*\\)$`, "s").exec(t);
  if (set?.[1] !== undefined && set[2] !== undefined && set[3] !== undefined) {
    const n = Number(set[2]);
    const text = vimString(set[3]);
    if (set[1] === "setline") {
      replace(b, n, n, [text]);
      await save(b, `replace ${n}-${n}`);
    } else {
      replace(b, n + 1, n, [text]);
      await save(b, `replace ${n + 1}-${n}`);
    }
    return "0";
  }
  return fail(
    `E15: Invalid expression: "${t.slice(0, 80)}" (this stand-in answers getline, setline, append, and rex's nvim.ts)`,
  );
}

const argv = process.argv.slice(2);
const server = argv.indexOf("--server");
const remote = argv.indexOf("--remote-expr");
if (server === -1 || remote === -1 || argv[remote + 1] === undefined) {
  await log(`unsupported ${argv.join(" ").slice(0, 120)}`);
  fail("nvim stand-in: only --server <socket> --remote-expr <expr> reaches the open buffer");
}
const buffer = await load();
process.stdout.write(await expr(buffer, argv[remote + 1] ?? ""));
