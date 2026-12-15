import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { call, evalRemote } from "./nvim";

// The sandbox allows Unix sockets only under /tmp/claude.
const ROOT = "/tmp/claude";
const DOC = `${["# Draft", "", "intro", "", "## Details", "", "body"].join("\n")}\n`;

let dir: string;
let socket: string;
let doc: string;
let nvim: ReturnType<typeof Bun.spawn>;

async function keys(text: string): Promise<void> {
  const proc = Bun.spawn(["nvim", "--server", socket, "--remote-send", text]);
  await proc.exited;
  await Bun.sleep(100);
}

async function lines(): Promise<string[]> {
  const state = await call(socket, { op: "read" });
  return state.text ?? [];
}

async function listening(attempts: number): Promise<void> {
  const ready = await evalRemote(socket, "1").then(
    () => true,
    () => false,
  );
  if (ready) {
    return;
  }
  if (attempts <= 1) {
    throw new Error("nvim did not start listening");
  }
  await Bun.sleep(100);
  await listening(attempts - 1);
}

beforeAll(async () => {
  mkdirSync(ROOT, { recursive: true });
  dir = mkdtempSync(join(ROOT, "nvim-"));
  socket = join(dir, "s.sock");
  doc = join(dir, "doc.md");
  await Bun.write(doc, DOC);
  nvim = Bun.spawn(["nvim", "--headless", "--clean", "--listen", socket, doc], {
    stdin: "ignore",
    stdout: "ignore",
    stderr: "ignore",
  });
  await listening(50);
});

afterAll(async () => {
  nvim.kill();
  await rm(dir, { recursive: true, force: true });
});

describe("live buffer", () => {
  test("jump finds a heading and moves the cursor", async () => {
    const script = join(import.meta.dirname, "nvim.ts");
    const proc = Bun.spawn(["bun", script, "jump", "-s", socket, "--heading", "details"], {
      stdout: "pipe",
    });
    const out = await new Response(proc.stdout).text();
    expect(await proc.exited).toBe(0);
    expect(out).toContain("cursor=5:1");
  });

  test("selection reads the last visual selection", async () => {
    await keys("ggjjVj<Esc>");
    const state = await call(socket, { op: "selection" });
    expect(state.selection).toEqual({ first: 3, last: 4, kind: "V" });
    expect(state.text).toEqual(["intro", ""]);
  });

  test("each replace is one undo step and leaves the file on disk alone", async () => {
    const before = await call(socket, { op: "cursor" });
    await call(socket, { op: "replace", first: 3, last: 3, text: ["INTRO"], tick: before.tick });
    const after = await call(socket, { op: "replace", first: 7, last: 7, text: ["BODY", "more"] });
    expect(after.modified).toBe(true);
    expect(await Bun.file(doc).text()).toBe(DOC);

    await keys("u");
    expect(await lines()).toEqual(["# Draft", "", "INTRO", "", "## Details", "", "body"]);
    await keys("u");
    expect(await lines()).toEqual(DOC.trimEnd().split("\n"));
  });

  test("a replace during the user's insert does not merge with their typing", async () => {
    await keys("Gotyped");
    await call(socket, { op: "replace", first: 1, last: 1, text: ["# Renamed"] });
    await keys("<Esc>u");
    const text = await lines();
    expect(text[0]).toBe("# Draft");
    expect(text.at(-1)).toBe("typed");
  });

  test("the file guard resolves symlinks and refuses another file", async () => {
    const state = await call(socket, { op: "cursor" }, doc);
    expect(await realpath(state.file)).toBe(await realpath(doc));
    const failure = await call(socket, { op: "cursor" }, join(dir, "other.md")).catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({ name: "NvimError" });
  });

  test("jump leaves the cursor alone while the user is in insert mode", async () => {
    await keys("ggi");
    const state = await call(socket, { op: "jump", line: 5 });
    await keys("<Esc>");
    expect(state).toMatchObject({ skipped: true, line: 1 });
  });

  test("a server that never answers fails fast instead of hanging", async () => {
    const silent = Bun.listen({
      unix: join(dir, "silent.sock"),
      socket: {
        data: (client) => {
          client.timeout(30);
        },
      },
    });
    const failure = await call(join(dir, "silent.sock"), { op: "cursor" }).catch(
      (error: unknown) => error,
    );
    silent.stop(true);
    expect(failure).toMatchObject({ name: "NvimError" });
    expect(String(failure)).toContain("did not answer");
  });

  test("a stale tick refuses the edit", async () => {
    const failure = await call(socket, {
      op: "replace",
      first: 1,
      last: 1,
      text: ["x"],
      tick: 1,
    }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ name: "NvimError" });
  });
});
