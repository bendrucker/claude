// Runs bin/summarize and bin/summarize.ts on the same inputs and compares
// exit code, stdout and stderr. Delete it together with bin/summarize.
import { afterAll, expect, test } from "bun:test";
import { chmodSync, closeSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const dir = mkdtempSync("/var/tmp/summarize-parity.");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const oldCommand = ["bash", join(root, "bin/summarize")];
const newCommand = [process.execPath, join(root, "bin/summarize.ts")];

async function run(command: string[], args: string[], stdin?: string | Uint8Array, locale = "C.UTF-8") {
  const proc = Bun.spawn([...command, ...args], {
    cwd: dir,
    env: { ...process.env, LC_ALL: locale },
    stdin: typeof stdin === "string" ? Bun.file(stdin) : (stdin ?? "ignore"),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exit, stdout, stderr };
}

async function same(args: string[], stdin?: string | Uint8Array, locale?: string) {
  const [before, after] = await Promise.all([
    run(oldCommand, args, stdin, locale),
    run(newCommand, args, stdin, locale),
  ]);
  expect({ args, ...after }).toEqual({ args, ...before });
}

function fixture(name: string, content: string | Uint8Array) {
  writeFileSync(join(dir, name), content);
  return name;
}

const CHUNK = 96 * 1024;
const filler = (length: number) => "x".repeat(length - 1) + "\n";

const contents: Record<string, string | Uint8Array> = {
  empty: "",
  blank: "\n\n",
  nomatch: "hello\n  [INFO] indented\n",
  crlf: "\r[A] no\n[B]\r\n",
  noNewline: "[A] x\n[B]",
  adjacent: "[A][B] x\n[][C]\n[[D]]\n[E F]\n[G\n]\n",
  charset: "﻿[BOM] x\n[É] x\n[info] x\n[AB1] x\n[OK] é\n",
  ties: "[ERROR]\n[ERR]\n[WARN]\n[INFO]\n[INFO]\n[Z]\n[A]\n",
  wideCounts: "[A]\n".repeat(12345) + "[B]\n".repeat(9),
  longTag: `[${"Q".repeat(5000)}] x\n`,
  longLine: `[A] ${"y".repeat(3 * CHUNK)}\n[B]\n`,
  invalidUtf8: Buffer.from("[A] \xff\xfe\n\xff[B]\n[C]\n", "latin1"),
  nulAfterMatch: "[A]\n\0\n",
  nulLeading: "\0".repeat(5000) + "[A]\n[B]\n",
  nulSplitsLine: "x\0[A]\n",
  nulNoMatch: "x\0y\n",
  nulInTag: "[A\0]\n",
  nulSecondChunk: "[A]\n" + filler(CHUNK) + "\0\n[B]\n",
  nulSecondChunkNoLaterMatch: "[A]\n" + filler(CHUNK) + "\0\n",
  tagStraddlesIntoNul: filler(CHUNK - 2) + "[ABC] \0\n",
  tagEndsBeforeBoundary: filler(CHUNK - 4) + "[A]\n" + "\0",
  lineStraddlesIntoNul: filler(CHUNK - 5) + "[A] tail\n\0",
  nulThirdChunk: "[A] x\n".repeat(40000) + "\0[B]\n",
};

test.each(Object.keys(contents))("file and stdin: %s", async (key) => {
  const name = fixture(key, contents[key]!);
  await same([name]);
  await same([], join(dir, name));
  await same(["-"], join(dir, name));
});

test("the log the nightly job reads", async () => {
  await same([join(root, "logs/app.log")]);
});

test("arguments", async () => {
  const log = fixture("log", "[A]\n");
  fixture("with space", "[B]\n");
  fixture("locked", "[C]\n");
  chmodSync(join(dir, "locked"), 0o000);
  mkdirSync(join(dir, "folder"));
  for (const args of [["with space"], ["missing"], ["locked"], ["folder"], ["/dev/null"], ["--help"], ["-x"], [log, "extra"], [log, "--"]]) {
    await same(args);
  }
  await same([""], join(dir, log));
  const [before, after] = [oldCommand, newCommand].map((command) =>
    Bun.spawnSync(["sh", "-c", '"$@" <folder', "sh", ...command], { cwd: dir }),
  );
  expect([after!.exitCode, after!.stderr.toString()]).toEqual([before!.exitCode, before!.stderr.toString()]);
  await same(["/dev/stdin"], join(dir, log));
});

// Differences that remain, pinned on both sides. None has been signed off.
test("known difference: bun drops a leading --", async () => {
  const log = fixture("dashes", "[A]\n");
  expect(await run(oldCommand, ["--", log])).toEqual({ exit: 2, stdout: "", stderr: "summarize: cannot read --\n" });
  expect(await run(newCommand, ["--", log])).toEqual({ exit: 0, stdout: "      1 A\n", stderr: "" });
});

test("known difference: a file name starting with - is a grep option to the old script", async () => {
  fixture("-c", "[A]\n");
  expect(await run(oldCommand, ["-c"])).toEqual({ exit: 1, stdout: "", stderr: "" });
  expect(await run(newCommand, ["-c"])).toEqual({ exit: 0, stdout: "      1 A\n", stderr: "" });
});

test("known difference: grep rejects a whole sparse file, the port only from the hole on", async () => {
  const name = fixture("sparse", "[A]\n".repeat(50_000));
  const fd = openSync(join(dir, name), "r+");
  writeSync(fd, "[B]\n", 2_000_000);
  closeSync(fd);
  const message = "grep: sparse: binary file matches\n";
  expect(await run(oldCommand, [name])).toEqual({ exit: 1, stdout: "", stderr: message + "summarize: no log lines\n" });
  expect(await run(newCommand, [name])).toEqual({ exit: 0, stdout: "  49152 A\n", stderr: message });
});

test("known difference: wording of a failed write", async () => {
  const name = fixture("full", "[A]\n");
  const toFull = (command: string[]) => run(["sh", "-c", '"$@" >/dev/full', "sh", ...command], [name]);
  const [before, after] = await Promise.all([toFull(oldCommand), toFull(newCommand)]);
  expect([before.exit, after.exit]).toEqual([1, 1]);
  expect(before.stderr).toContain("printf: write error: No space left on device");
  expect(after.stderr).toStartWith("summarize: write error: ENOSPC");
});

test("piped stdin", async () => {
  for (const text of ["[A]\n[B]\n[A]\n", "", "nothing\n", "[A]\n\0\n"]) {
    await same([], Buffer.from(text));
  }
});

// cron usually runs with the C locale.
test.each(["C", "POSIX"])("locale %s", async (locale) => {
  for (const key of ["ties", "charset", "invalidUtf8", "nulAfterMatch"]) {
    await same([fixture(key, contents[key]!)], undefined, locale);
  }
});

test("random inputs", async () => {
  const tokens = ["[", "]", "A", "B", "ERR", "a", "1", " ", "\n", "\n", "\n", "[A]", "[B] ", "\r", "é"];
  let seed = 1;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 400; i++) {
    const pool = i % 4 === 0 ? [...tokens, "\0"] : tokens;
    const text = Array.from({ length: random(60) }, () => pool[random(pool.length)]).join("");
    await same([fixture("random", text)]);
  }
  for (let i = 0; i < 40; i++) {
    const lines = Array.from({ length: 30000 }, () => `[${"ABC"[random(3)]}] ${"z".repeat(random(20))}\n`).join("");
    const bytes = Buffer.from(lines);
    bytes[random(bytes.length)] = 0;
    await same([fixture("random", bytes)]);
  }
}, 120_000);
