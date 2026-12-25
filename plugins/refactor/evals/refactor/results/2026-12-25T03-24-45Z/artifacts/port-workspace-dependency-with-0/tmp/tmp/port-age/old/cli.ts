#!/usr/bin/env bun
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseAge, UsageError } from "./age";

function fail(message: string): never {
  console.error(`fleet-backup: ${message}`);
  process.exit(2);
}

const [command, dir, ...rest] = process.argv.slice(2);
if (!command || !dir) fail("usage: fleet-backup prune|verify <dir> [options]");

let keep: number | undefined;
let maxAge: number | undefined;
let dryRun = false;
try {
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--keep") keep = parseAge(rest[++i] ?? "");
    else if (flag === "--max-age") maxAge = parseAge(rest[++i] ?? "");
    else if (flag === "--dry-run") dryRun = true;
    else fail(`unknown option ${flag}`);
  }
} catch (err) {
  if (err instanceof UsageError) fail(err.message);
  throw err;
}

const now = Date.now();
const snapshots = readdirSync(dir)
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.tar$/.test(name))
  .sort();
const ageOf = (name: string) => (now - Date.parse(`${name.slice(0, 10)}T00:00:00Z`)) / 1000;

if (command === "prune") {
  if (keep === undefined) fail("prune needs --keep");
  let kept = 0;
  for (const name of snapshots) {
    if (ageOf(name) > keep) {
      console.log(`${dryRun ? "would delete" : "delete"} ${name}`);
      if (!dryRun) rmSync(join(dir, name));
    } else {
      kept++;
    }
  }
  console.log(`kept ${kept}`);
} else if (command === "verify") {
  if (maxAge === undefined) fail("verify needs --max-age");
  const newest = snapshots.at(-1);
  if (!newest) {
    console.log("no snapshots");
    process.exit(1);
  }
  const hours = Math.floor(ageOf(newest) / 3600);
  if (ageOf(newest) > maxAge) {
    console.log(`stale: newest ${newest} is ${hours}h old`);
    process.exit(1);
  }
  console.log(`ok: newest ${newest} is ${hours}h old`);
} else {
  fail(`unknown command ${command}`);
}
