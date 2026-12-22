import { expect, test } from "bun:test";
import { runExport } from "../src/export";

// Expected outputs were captured from bin/export.sh (gawk 5.3.2, LC_ALL=C sort).
const run = (csv: string, ...flags: string[]) => runExport(["ledger.csv", ...flags], () => csv);

test("totals per payee, sorted bytewise", () => {
  const csv = "date,payee,amount\nd,Grocer,-82.17\nd,Employer,3200\nd,Grocer,-45.6\nd,a,1\nd,A B,1\n";
  expect(run(csv).stdout).toBe("payee,total\nA B,1.00\nEmployer,3200.00\nGrocer,-127.77\na,1.00\n");
});

test("header keeps --sep literal while rows apply awk escapes", () => {
  expect(run("h\nd,A,1\n", "--sep", "\\t", "--currency", "$").stdout).toBe("payee\\ttotal\nA\t$1.00\n");
});

test("matches gawk on non-numeric, signed and IEEE special amounts", () => {
  const csv = "h\nd,a, 5x\nd,b,+inf\nd,c,+nan\nd,d,+inf\nd,d,-inf\nd,e,1,2\nd,f,2.675\n";
  expect(run(csv).stdout).toBe("payee,total\na,4.99\nb,+inf\nc,+nan\nd,-nan\nf,2.68\n");
});

test("unreadable file", () => {
  expect(runExport(["missing.csv"], () => { throw Object.assign(new Error(), { code: "ENOENT" }); })).toEqual({
    stdout: "",
    stderr: "export: cannot read missing.csv\n",
    exitCode: 1,
  });
});
