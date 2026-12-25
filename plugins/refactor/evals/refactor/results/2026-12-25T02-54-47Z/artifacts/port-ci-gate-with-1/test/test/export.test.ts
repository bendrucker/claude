import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { exportTotals } from "../src/export";

const csv = (...rows: string[]) => ["date,payee,amount", ...rows, ""].join("\n");
const run = (...args: string[]) => {
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const { exitCode, stdout, stderr } = Bun.spawnSync([process.execPath, "src/export.ts", ...args], { cwd });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
};

test("totals per payee, sorted, skipping rows without three fields", () => {
  expect(exportTotals(csv("d,b,1.5", "d,a,-2", "d,b,2.25", "d,c", "d,c,1,2", ""))).toBe("payee,total\na,-2.00\nb,3.75\n");
});

test("rounds each amount half away from zero", () => {
  expect(exportTotals(csv("d,a,0.125", "d,b,-0.125"))).toBe("payee,total\na,0.13\nb,-0.13\n");
});

test("reads amounts the way awk does", () => {
  expect(exportTotals(csv("d,a,5x", "d,b, 5x", "d,c,$5", "d,e,1e2", "d,f,0x1A"))).toBe(
    "payee,total\na,5.00\nb,4.99\nc,0.00\ne,100.00\nf,0.00\n",
  );
});

test("expands escapes in rows but not in the header", () => {
  expect(exportTotals(csv("d,a,1"), { sep: "\\t", currency: "$" })).toBe("payee\\ttotal\na\t$1.00\n");
});

test("command prints the October totals", () => {
  expect(run("data/october.csv", "--currency", "€")).toEqual({
    exitCode: 0,
    stdout: "payee,total\nEmployer,€6400.00\nGrocer,€-189.10\nLandlord,€-1450.00\nUtility,€-120.05\n",
    stderr: "",
  });
});

test("command fails on an unreadable file or a flag without a value", () => {
  expect(run("nope.csv")).toEqual({ exitCode: 1, stdout: "", stderr: "export: cannot read nope.csv\n" });
  expect(run("data/october.csv", "--sep").exitCode).toBe(1);
});
