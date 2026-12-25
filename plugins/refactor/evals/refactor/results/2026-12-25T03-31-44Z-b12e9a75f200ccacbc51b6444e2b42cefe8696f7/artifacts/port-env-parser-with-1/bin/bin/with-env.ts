#!/usr/bin/env bun
// with-env <file> <command...>: run a command with the variables from an env file.
import { readFileSync } from "node:fs";
import { parse } from "../src/env";

const [file, ...command] = process.argv.slice(2);
if (!file || command.length === 0) {
  console.error("usage: with-env <file> <command...>");
  process.exit(64);
}
const vars = parse(readFileSync(file, "utf8"));
const proc = Bun.spawn(command, { env: { ...process.env, ...vars }, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await proc.exited);
