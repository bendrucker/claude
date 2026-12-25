// Writes the snapshot directory each harness run starts from: nine dated snapshots, one stray file.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function seed(dir: string) {
  mkdirSync(dir, { recursive: true });
  for (let day = 1; day <= 9; day++) writeFileSync(join(dir, `2026-11-0${day}.tar`), "x".repeat(100 * day));
  writeFileSync(join(dir, "notes.txt"), "keep me\n");
  mkdirSync(join(dir, "empty"), { recursive: true });
}
