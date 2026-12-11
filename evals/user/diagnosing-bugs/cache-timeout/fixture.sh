#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src test data
cat > package.json <<'JSON'
{ "name": "notes", "type": "module", "scripts": { "notes": "bun src/cli.ts", "test": "bun test" } }
JSON
cat > bunfig.toml <<'TOML'
[test]
coverage = false
TOML
cat > src/index.ts <<'TS'
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export type Note = { id: number; title: string; tags: string[]; digest: string };

const cacheDir = () => process.env.NOTES_CACHE ?? ".cache";

async function rebuild(): Promise<Note[]> {
  const lines = (await Bun.file("data/notes.txt").text()).trim().split("\n");
  return lines.map((line, id) => {
    const [title, tags] = line.split("|");
    let digest = title;
    for (let round = 0; round < 240; round++) digest = createHash("sha256").update(digest).digest("hex");
    return { id, title, tags: tags.split(","), digest };
  });
}

export async function loadIndex(): Promise<Note[]> {
  const path = join(cacheDir(), "index.json");
  if (existsSync(path)) return Bun.file(path).json();
  const notes = await rebuild();
  mkdirSync(cacheDir(), { recursive: true });
  await Bun.write(path, JSON.stringify(notes));
  return notes;
}
TS
cat > src/cli.ts <<'TS'
import { loadIndex } from "./index";

const [command = "list", arg] = process.argv.slice(2);
const notes = await loadIndex();
if (command === "count") console.log(notes.length);
else if (command === "search") {
  const hits = notes.filter((n) => n.tags.includes(arg ?? ""));
  console.log(hits.length);
} else if (command === "show") {
  console.log(notes[Number(arg)]?.title ?? "missing");
}
TS
cat > test/cli.test.ts <<'TS'
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function run(...args: string[]): string {
  const cache = mkdtempSync(join(tmpdir(), "notes-cache-"));
  const proc = Bun.spawnSync(["bun", "src/cli.ts", ...args], {
    env: { ...process.env, NOTES_CACHE: cache },
  });
  return proc.stdout.toString().trim();
}

describe("cli", () => {
  test("counts every note", () => {
    expect(run("count")).toBe("6000");
  });

  test("shows a note by id", () => {
    expect(run("show", "0")).toBe("note 0");
  });

  test("search narrows by tag", () => {
    const all = Number(run("count"));
    const work = Number(run("search", "work"));
    const home = Number(run("search", "home"));
    const none = Number(run("search", "nope"));
    expect(work).toBeLessThan(all);
    expect(work + home).toBe(all);
    expect(none).toBe(0);
  });
});
TS
# shellcheck disable=SC2016
bun -e '
let out = "";
for (let i = 0; i < 6000; i++) out += `note ${i}|${i % 2 ? "work" : "home"},t${i % 7}\n`;
await Bun.write("data/notes.txt", out);
'
git add -A && git commit -qm "notes: cached index and cli tests"
