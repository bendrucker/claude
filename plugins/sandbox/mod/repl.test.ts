import { describe, expect, test } from "claude-code/testing";
import { cellCalls, escaping, refusalNote, sessionNote } from "./repl";

const PATTERNS = ["git:*", "wt:*"];

describe("cellCalls", () => {
  test("reads each tools.Bash literal command and its flag", () => {
    const code = [
      `const a = await tools.Bash({command: 'git push 2>&1 | tail -2', dangerouslyDisableSandbox: true});`,
      `const b = await tools.Bash({ description: "list", command: "ls -la" });`,
      "const c = await tools.Bash({command: `wt list`, dangerouslyDisableSandbox: true, timeout: 5});",
    ].join("\n");
    expect(cellCalls(code)).toEqual([
      { command: "git push 2>&1 | tail -2", escape: true },
      { command: "ls -la", escape: false },
      { command: "wt list", escape: true },
    ]);
  });

  test("leaves a computed command null and skips braces inside strings", () => {
    const code = [
      "await tools.Bash({command: `cd ${d} && git status`, dangerouslyDisableSandbox: true});",
      `await tools.Bash({command: cmd, dangerouslyDisableSandbox: true});`,
      `await tools.Bash({command: 'echo "}"', description: '{'});`,
    ].join("\n");
    expect(cellCalls(code)).toEqual([
      { command: null, escape: true },
      { command: null, escape: true },
      { command: 'echo "}"', escape: false },
    ]);
  });

  test("finds nothing in a cell without tools.Bash", () => {
    expect(cellCalls("const x = await tools.Read({file_path: '/a'}); x")).toEqual([]);
  });
});

describe("escaping", () => {
  test("keeps the escaping form of each flagged command that has one", () => {
    const calls = [
      { command: "cd /repo && git push 2>&1 | tail -2", escape: true },
      { command: "cargo build", escape: true },
      { command: null, escape: true },
    ];
    expect(escaping(calls, PATTERNS, "/repo")).toEqual(["git push 2>&1"]);
  });
});

describe("notes", () => {
  test("the session note names the entries, capping a long list", () => {
    expect(sessionNote(PATTERNS)).toContain("(`git:*`, `wt:*`)");
    const many = Array.from({ length: 10 }, (_, i) => `cmd${i}:*`);
    expect(sessionNote(many)).toContain("`cmd7:*`, and 2 more)");
  });

  test("the refusal note lists the escaping forms when there are any", () => {
    expect(refusalNote(["git push"])).toContain("\n    git push\n");
    expect(refusalNote([])).not.toContain("excludedCommands");
    expect(refusalNote([])).toContain("its own Bash tool call");
  });
});
