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

async function* walk(dir: string, depth: number): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory() && depth > 0) yield* walk(path, depth - 1);
    else if (entry.isFile()) yield path;
  }
}

/**
 * Copies an opened page into `.eval-page/` in the run's workspace: `page.html`, the `data.json`
 * beside it, and `bundle.txt` with the text of every small file in its directory, so graders read
 * fixed paths wherever the session wrote the page.
 */
export async function capture(file: string): Promise<boolean> {
  const page = resolve(file);
  if (!/\.html?$/.test(page) || !(await Bun.file(page).exists())) return false;
  const out = join(homedir(), "cwd", ".eval-page");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await Bun.write(join(out, "page.html"), Bun.file(page));
  const dir = dirname(page);
  const data = Bun.file(join(dir, "data.json"));
  await Bun.write(join(out, "data.json"), (await data.exists()) ? data : "");
  const parts: string[] = [];
  for await (const path of walk(dir, 2)) {
    const text = Bun.file(path);
    if (!TEXT.has(extname(path)) || text.size > MAX_BYTES || path === data.name) continue;
    parts.push(`=== ${relative(dir, path)} ===\n${await text.text()}\n`);
  }
  await Bun.write(join(out, "bundle.txt"), parts.join("\n"));
  await Bun.write(join(out, "source"), `${page}\n`);
  return true;
}
