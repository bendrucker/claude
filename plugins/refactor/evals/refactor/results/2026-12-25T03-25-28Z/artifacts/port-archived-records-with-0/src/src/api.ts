import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, isEntry } from "./entry";

const dir = process.env.ENTRIES_DIR ?? "data/entries";

Bun.serve({
  port: Number(process.env.PORT ?? 8080),
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method !== "POST" || url.pathname !== "/entries") return new Response("not found", { status: 404 });
    const body: unknown = await req.json().catch(() => null);
    if (!isEntry(body)) return new Response("invalid entry", { status: 400 });
    const file = join(dir, `${body.date.slice(0, 7)}.json`);
    const entries: Entry[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
    entries.push(body);
    writeFileSync(file, `${JSON.stringify(entries, null, 2)}\n`);
    return new Response(null, { status: 201 });
  },
});
