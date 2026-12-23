import { expect, test } from "bun:test";
import { join } from "node:path";

const script = `
import { PreToolUse, readInput } from ${JSON.stringify(join(import.meta.dirname, "index.ts"))};
const input = await readInput(PreToolUse, "probe");
console.log(JSON.stringify(input === null ? null : input.tool_name));
`;

async function run(stdin: string): Promise<{ stdout: string; stderr: string; code: number }> {
  const proc = Bun.spawn(["bun", "-e", script], {
    stdin: new Blob([stdin]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout: stdout.trim(), stderr, code };
}

test("readInput returns the parsed envelope", async () => {
  const result = await run(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash" }));
  expect(result).toMatchObject({ stdout: '"Bash"', stderr: "", code: 0 });
});

test.each([
  ["text that is not JSON", "{"],
  ["another event's envelope", JSON.stringify({ hook_event_name: "Stop" })],
  ["empty stdin", ""],
])("readInput reports %s and returns null", async (_name, stdin) => {
  const result = await run(stdin);
  expect(result.stdout).toBe("null");
  expect(result.code).toBe(0);
  expect(result.stderr).toStartWith("[probe] Failed to parse hook input: probe stdin");
});
