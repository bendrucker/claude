#!/usr/bin/env bun
// Reads and edits the live buffer of an nvim started with `--listen <socket>`.
// Each edit is one step in the user's undo history, and the file on disk is unchanged.
import { Command, InvalidArgumentError } from "@commander-js/extra-typings";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";
import { z } from "zod";

const NVIM_TIMEOUT_MS = 3000;

// One Lua expression evaluated in nvim. It receives a base64 JSON payload as _A,
// so no argument text ever passes through Vimscript or Lua quoting.
const LUA = `
(function(encoded)
  local a = vim.json.decode(vim.base64.decode(encoded))
  local buf = vim.api.nvim_get_current_buf()
  local win = vim.api.nvim_get_current_win()
  local function state()
    local pos = vim.api.nvim_win_get_cursor(win)
    return {
      file = vim.api.nvim_buf_get_name(buf),
      modified = vim.bo[buf].modified,
      tick = vim.api.nvim_buf_get_changedtick(buf),
      line = pos[1],
      col = pos[2] + 1,
      mode = vim.api.nvim_get_mode().mode,
      lines = vim.api.nvim_buf_line_count(buf),
    }
  end
  local s = state()
  local function real(path)
    return vim.uv.fs_realpath(path) or vim.fn.fnamemodify(path, ":p")
  end
  if a.file and real(a.file) ~= real(s.file) then
    return vim.json.encode({ error = "current buffer is " .. s.file .. ", not " .. a.file })
  end
  if a.op == "read" then
    local first = a.first or 1
    local last = a.last or s.lines
    s.first = first
    s.text = vim.api.nvim_buf_get_lines(buf, first - 1, last, false)
  elseif a.op == "selection" then
    local m = s.mode:sub(1, 1)
    local from, to, kind
    if m == "v" or m == "V" or m == "\\22" then
      from, to, kind = vim.fn.getpos("v"), vim.fn.getpos("."), m
    else
      from, to, kind = vim.fn.getpos("'<"), vim.fn.getpos("'>"), vim.fn.visualmode()
    end
    if from[2] > 0 and to[2] > 0 then
      local first, last = math.min(from[2], to[2]), math.max(from[2], to[2])
      s.selection = { first = first, last = last, kind = kind == "\\22" and "block" or kind }
      s.first = first
      s.text = vim.api.nvim_buf_get_lines(buf, first - 1, last, false)
    end
  elseif a.op == "jump" then
    local m = s.mode:sub(1, 1)
    if m == "i" or m == "R" then
      s.skipped = true
      return vim.json.encode(s)
    end
    if a.line < 1 or a.line > s.lines then
      return vim.json.encode({ error = "line " .. a.line .. " is outside 1-" .. s.lines })
    end
    vim.api.nvim_win_set_cursor(win, { a.line, 0 })
    vim.api.nvim_win_call(win, function() vim.cmd("normal! zt") end)
    s = state()
  elseif a.op == "replace" then
    if a.tick and a.tick ~= s.tick then
      return vim.json.encode({ error = "buffer changed since tick " .. a.tick .. ", now " .. s.tick .. ": read it again" })
    end
    if a.first < 1 or a.last < a.first - 1 or a.last > s.lines then
      return vim.json.encode({ error = "range " .. a.first .. "-" .. a.last .. " is outside 1-" .. s.lines })
    end
    vim.o.undolevels = vim.o.undolevels
    vim.api.nvim_buf_set_lines(buf, a.first - 1, a.last, true, a.text)
    s = state()
  end
  return vim.json.encode(s)
end)(_A)
`;

// vim.json encodes an empty Lua table as an object.
const Lines = z.union([z.array(z.string()), z.object({}).transform((): string[] => [])]);

const Reply = z.union([
  z.object({ error: z.string() }),
  z.object({
    file: z.string(),
    modified: z.boolean(),
    tick: z.number(),
    line: z.number(),
    col: z.number(),
    mode: z.string(),
    lines: z.number(),
    first: z.number().optional(),
    text: Lines.optional(),
    selection: z.object({ first: z.number(), last: z.number(), kind: z.string() }).optional(),
    skipped: z.boolean().optional(),
  }),
]);
type Reply = z.infer<typeof Reply>;
export type State = Exclude<Reply, { error: string }>;

export type Request =
  | { op: "read"; first?: number | undefined; last?: number | undefined }
  | { op: "cursor" }
  | { op: "selection" }
  | { op: "jump"; line: number }
  | { op: "replace"; first: number; last: number; text: string[]; tick?: number | undefined };

function vimString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function expression(request: Request & { file?: string | undefined }): string {
  const lua = LUA.trim().replaceAll(/\n\s*/g, " ");
  const payload = btoa(String.fromCodePoint(...new TextEncoder().encode(JSON.stringify(request))));
  return `luaeval(${vimString(lua)}, ${vimString(payload)})`;
}

export class NvimError extends Error {
  override name = "NvimError";
}

export type Eval = (socket: string, expr: string) => Promise<string>;

export const evalRemote: Eval = async (socket, expr) => {
  const proc = Bun.spawn(["nvim", "--server", socket, "--remote-expr", expr], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    timeout: NVIM_TIMEOUT_MS,
    killSignal: "SIGKILL",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (proc.signalCode !== null) {
    throw new NvimError(
      `nvim did not answer within ${NVIM_TIMEOUT_MS / 1000}s. It is likely waiting on a prompt such as W12 or hit-enter: rex capture its pane and ask the user to answer it.`,
    );
  }
  if (code !== 0) {
    throw new NvimError(
      `nvim --server ${socket} failed: ${(stderr === "" ? stdout : stderr).trim().split("\n")[0]}`,
    );
  }
  return stdout;
};

export async function call(
  socket: string,
  request: Request,
  file?: string,
  evaluate: Eval = evalRemote,
): Promise<State> {
  const reply = Reply.parse(JSON.parse(await evaluate(socket, expression({ ...request, file }))));
  if ("error" in reply) {
    throw new NvimError(reply.error);
  }
  return reply;
}

export function header(state: State): string {
  return `${state.file}  lines=${state.lines}  tick=${state.tick}  modified=${state.modified}  cursor=${state.line}:${state.col}  mode=${state.mode}`;
}

export function numbered(first: number, text: string[]): string {
  return text.map((line, index) => `${String(first + index).padStart(5)}  ${line}`).join("\n");
}

export function render(state: State): string {
  const lines = [header(state)];
  if (state.selection) {
    lines.push(
      `selection ${state.selection.first}-${state.selection.last} ${state.selection.kind}`,
    );
  }
  if (state.text && state.text.length > 0) {
    lines.push(numbered(state.first ?? 1, state.text));
  }
  return lines.join("\n");
}

export function headingLine(markdown: string, title: string): number | null {
  const wanted = title.trim().toLowerCase();
  const headings: { line: number; text: string }[] = [];
  const walk = (node: ReturnType<typeof fromMarkdown>["children"][number]): void => {
    if (node.type === "heading" && node.position) {
      headings.push({ line: node.position.start.line, text: toString(node).trim().toLowerCase() });
    }
    if ("children" in node) {
      for (const child of node.children) {
        walk(child);
      }
    }
  };
  for (const child of fromMarkdown(markdown).children) {
    walk(child);
  }
  const match =
    headings.find((heading) => heading.text === wanted) ??
    headings.find((heading) => heading.text.includes(wanted));
  return match?.line ?? null;
}

export function splitText(text: string): string[] {
  if (text === "") {
    return [];
  }
  return text.replace(/\n$/, "").split("\n");
}

function int(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n)) {
    throw new InvalidArgumentError("Not an integer.");
  }
  return n;
}

const socketOption = ["-s, --socket <path>", "socket nvim was started with (--listen)"] as const;
const fileOption = ["-f, --file <path>", "fail unless this file is the current buffer"] as const;

async function run(action: () => Promise<string>): Promise<void> {
  try {
    console.log(await action());
  } catch (error) {
    if (!(error instanceof NvimError)) {
      throw error;
    }
    console.error(error.message);
    process.exitCode = 1;
  }
}

export const program = new Command("nvim")
  .description("Read and edit the live buffer of an nvim listening on a socket.")
  .addCommand(
    new Command("read")
      .description("Print the buffer with line numbers, after a state header.")
      .requiredOption(...socketOption)
      .option(...fileOption)
      .option("--first <line>", "first line to print", int)
      .option("--last <line>", "last line to print", int)
      .action((options) =>
        run(async () =>
          render(
            await call(
              options.socket,
              { op: "read", first: options.first, last: options.last },
              options.file,
            ),
          ),
        ),
      ),
  )
  .addCommand(
    new Command("cursor")
      .description("Print the state header: file, line count, tick, modified, cursor, and mode.")
      .requiredOption(...socketOption)
      .option(...fileOption)
      .action((options) =>
        run(async () => header(await call(options.socket, { op: "cursor" }, options.file))),
      ),
  )
  .addCommand(
    new Command("selection")
      .description("Print the live visual selection, or else the last one, as numbered lines.")
      .requiredOption(...socketOption)
      .option(...fileOption)
      .action((options) =>
        run(async () => {
          const state = await call(options.socket, { op: "selection" }, options.file);
          return state.selection ? render(state) : `${header(state)}\nno visual selection`;
        }),
      ),
  )
  .addCommand(
    new Command("jump")
      .description("Move the cursor to a line or markdown heading and scroll it to the top.")
      .requiredOption(...socketOption)
      .option(...fileOption)
      .option("--line <line>", "line number", int)
      .option("--heading <title>", "heading title, exact match first, then substring")
      .action((options) =>
        run(async () => {
          let line = options.line;
          if (options.heading !== undefined) {
            const buffer = await call(options.socket, { op: "read" }, options.file);
            line = headingLine((buffer.text ?? []).join("\n"), options.heading) ?? undefined;
            if (line === undefined) {
              throw new NvimError(`no heading matches "${options.heading}"`);
            }
          }
          if (line === undefined) {
            throw new NvimError("pass --line or --heading");
          }
          const state = await call(options.socket, { op: "jump", line }, options.file);
          return state.skipped === true
            ? `${header(state)}\nskipped: the user is typing in insert mode, so the cursor stays put. Tell them line ${line}.`
            : header(state);
        }),
      ),
  )
  .addCommand(
    new Command("replace")
      .description(
        "Replace lines first-last with stdin as one undo step. last = first - 1 inserts before first, and empty stdin deletes.",
      )
      .requiredOption(...socketOption)
      .option(...fileOption)
      .requiredOption("--first <line>", "first line to replace", int)
      .requiredOption("--last <line>", "last line to replace", int)
      .option("--tick <tick>", "fail unless the buffer's changedtick still matches", int)
      .option("--from <path>", "read the new text from this file instead of stdin")
      .action((options) =>
        run(async () => {
          const text = splitText(
            await (options.from === undefined ? Bun.stdin : Bun.file(options.from)).text(),
          );
          const request = {
            op: "replace",
            first: options.first,
            last: options.last,
            text,
            tick: options.tick,
          } as const;
          return header(await call(options.socket, request, options.file));
        }),
      ),
  );

if (import.meta.main) {
  await program.parseAsync();
}
