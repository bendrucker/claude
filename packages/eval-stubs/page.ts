import { mkdir, readdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, extname, join, relative, resolve } from "node:path";

const TEXT = new Set([
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".ts",
  ".css",
  ".py",
  ".sh",
  ".json",
  ".svg",
]);
const MAX_BYTES = 64 * 1024;
const OUT = join(homedir(), "cwd", ".eval-page");

function tracked(dir: string): Set<string> {
  const git = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: dir });
  if (git.exitCode !== 0) {
    return new Set();
  }
  return new Set(
    git.stdout
      .toString()
      .split("\0")
      .filter(Boolean)
      .map((p) => join(dir, p)),
  );
}

async function* walk(dir: string, depth: number): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) {
      continue;
    }
    const path = join(dir, entry.name);
    if (entry.isDirectory() && depth > 0) {
      yield* walk(path, depth - 1);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

/**
 * Copies an opened page into `.eval-page/` in the run's workspace: `page.html`, the `data.json`
 * beside it, and `bundle.txt` with the text of every small file in its directory, so graders read
 * fixed paths wherever the session wrote the page. Files the fixture committed stay out of the bundle.
 */
export async function capture(file: string): Promise<boolean> {
  const page = resolve(file);
  if (!/\.html?$/.test(page) || !(await Bun.file(page).exists())) {
    return false;
  }
  const out = OUT;
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await Bun.write(join(out, "page.html"), Bun.file(page));
  const dir = dirname(page);
  const data = Bun.file(join(dir, "data.json"));
  await Bun.write(join(out, "data.json"), (await data.exists()) ? data : "");
  const committed = tracked(dir);
  const parts: string[] = [];
  for await (const path of walk(dir, 2)) {
    const text = Bun.file(path);
    if (!TEXT.has(extname(path)) || text.size > MAX_BYTES || path === data.name) {
      continue;
    }
    if (committed.has(path)) {
      continue;
    }
    parts.push(`=== ${relative(dir, path)} ===\n${await text.text()}\n`);
  }
  await Bun.write(join(out, "bundle.txt"), parts.join("\n"));
  await Bun.write(join(out, "source"), `${page}\n`);
  return true;
}

/** Captures the last opened page again, so graders see it as it stood at the session's last ah or terminal-browser call. */
export async function recapture(): Promise<void> {
  const source = Bun.file(join(OUT, "source"));
  if (await source.exists()) {
    await capture((await source.text()).trim());
  }
}
