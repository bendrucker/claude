import { expect, test } from "bun:test";
import { exportTotals } from "../src/export";

const ROOT = `${import.meta.dir}/..`;
const run = (command: string[], args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync([...command, ...args], { cwd: ROOT });
  return { exitCode, stdout: stdout.toString("latin1"), stderr: stderr.toString() };
};

// Until bin/export.sh is retired, the port must match it.
test.each([
  [["data/october.csv"]],
  [["data/october.csv", "--sep", ";", "--currency", "€"]],
  [["--sep", "\\t", "data/october.csv"]],
  [["data/october.csv", "--sep", ""]],
  [["missing.csv"]],
  [[]],
])("matches bin/export.sh for %j", (args: string[]) => {
  expect(run(["bun", "src/export.ts"], args)).toEqual(run(["bash", "bin/export.sh"], args));
});

test("an option without a value fails", () => {
  const { exitCode, stdout } = run(["bun", "src/export.ts"], ["data/october.csv", "--sep"]);
  expect({ exitCode, stdout }).toEqual({ exitCode: 1, stdout: "" });
});

test("rounds each amount, ignores rows without three fields, and accepts CRLF", () => {
  expect(exportTotals("h\r\nd,A,0.125\r\nd,A,0.125\r\nd,B,-0.125\r\nd,C\r\nd,D,1,2\r\n")).toBe("payee,total\nA,0.26\nB,-0.13\n");
});

test("sorts whole lines by byte", () => {
  expect(exportTotals("h\nd,b,1\nd,A,1\nd,A B,1\nd,\xe9,1")).toBe("payee,total\nA B,1.00\nA,1.00\nb,1.00\n\xe9,1.00\n");
});
