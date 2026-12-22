import { describe, expect, test } from "bun:test";
import { call, expression, headingLine, NvimError, render, splitText } from "./nvim";
import type { State } from "./nvim";

function makeState(overrides: Partial<State> = {}): State {
  return {
    file: "/work/doc.md",
    modified: false,
    tick: 7,
    line: 3,
    col: 1,
    mode: "n",
    lines: 12,
    ...overrides,
  };
}

function payloadOf(expr: string): string {
  const match = /, '([A-Za-z0-9+/=]+)'\)$/.exec(expr);
  if (match?.[1] === undefined) {
    throw new Error(`no payload in ${expr}`);
  }
  const bytes = Uint8Array.from(atob(match[1]), (char) => char.codePointAt(0) ?? 0);
  return new TextDecoder().decode(bytes);
}

describe("expression", () => {
  test("carries text with quotes, backslashes, and non-ASCII through base64", () => {
    const text = [String.raw`it's \ "quoted"`, "naïve — ✓"];
    const expr = expression({ op: "replace", first: 2, last: 3, text });
    expect(JSON.parse(payloadOf(expr))).toEqual({ op: "replace", first: 2, last: 3, text });
  });

  test("is one line, with every single quote in the Lua doubled", () => {
    const expr = expression({ op: "cursor" });
    expect(expr).not.toContain("\n");
    expect(expr).toStartWith("luaeval('");
    const lua = expr.slice("luaeval('".length, expr.lastIndexOf("', '"));
    expect(lua.replaceAll("''", "")).not.toContain("'");
  });
});

describe("headingLine", () => {
  const markdown = [
    "# Plan",
    "",
    "```",
    "# Not a heading",
    "```",
    "",
    "## Open Questions",
    "",
    "> ### Quoted Part",
  ].join("\n");

  test.each<{ name: string; title: string; line: number | null }>([
    { name: "exact title", title: "plan", line: 1 },
    { name: "substring", title: "questions", line: 7 },
    { name: "heading inside a fence is skipped", title: "not a heading", line: null },
    { name: "nested heading", title: "quoted part", line: 9 },
    { name: "no match", title: "missing", line: null },
  ])("$name", ({ title, line }) => {
    expect(headingLine(markdown, title)).toBe(line);
  });
});

describe("splitText", () => {
  test.each<{ name: string; text: string; lines: string[] }>([
    { name: "empty deletes", text: "", lines: [] },
    { name: "one trailing newline dropped", text: "a\nb\n", lines: ["a", "b"] },
    { name: "blank line kept", text: "\n", lines: [""] },
    { name: "no trailing newline", text: "a", lines: ["a"] },
  ])("$name", ({ text, lines }) => {
    expect(splitText(text)).toEqual(lines);
  });
});

describe("render", () => {
  test("prints the header, selection, and numbered lines", () => {
    const state = makeState({
      first: 9,
      text: ["alpha", "beta"],
      selection: { first: 9, last: 10, kind: "V" },
    });
    expect(render(state)).toMatchInlineSnapshot(`
      "/work/doc.md  lines=12  tick=7  modified=false  cursor=3:1  mode=n
      selection 9-10 V
          9  alpha
         10  beta"
    `);
  });
});

describe("call", () => {
  test("turns an error reply into NvimError", async () => {
    const failure = await call("/sock", { op: "cursor" }, undefined, () =>
      Promise.resolve(JSON.stringify({ error: "range 5-9 is outside 1-3" })),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(NvimError);
    expect(failure).toMatchObject({ message: "range 5-9 is outside 1-3" });
  });

  test("reads an empty Lua table as no lines", async () => {
    const state = await call("/sock", { op: "read" }, undefined, () =>
      Promise.resolve(JSON.stringify({ ...makeState(), first: 1, text: {} })),
    );
    expect(state.text).toEqual([]);
  });
});
