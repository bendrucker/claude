import { describe, expect, test } from "bun:test";
import { DATA_SLOT, embed } from "./embed";

const page = `<main></main>\n${DATA_SLOT}\n<script>draw()</script>`;

function dataBlock(out: string): string {
  const match = /<script type="application\/json" id="view-data">(.*?)<\/script>/s.exec(out);
  if (match?.[1] === undefined) {
    throw new Error("no data block");
  }
  return match[1];
}

describe("embed", () => {
  test("round-trips the data through the block", () => {
    const data = {
      generatedAt: "2026-12-16T17:00:00Z",
      items: [{ id: "a", title: "Fix \u2028 retry" }],
    };
    expect(JSON.parse(dataBlock(embed(page, data)))).toEqual(data);
  });

  test("keeps a closing script tag in the data inside the block", () => {
    const out = embed(page, { title: "</script><img src=x onerror=alert(1)>" });
    expect(out.match(/<\/script>/g)).toHaveLength(2);
    expect(JSON.parse(dataBlock(out))).toEqual({ title: "</script><img src=x onerror=alert(1)>" });
  });

  test("refuses a page with no data slot", () => {
    expect(() => embed("<main></main>", {})).toThrow("has no");
  });

  test("refuses a page with two data slots", () => {
    expect(() => embed(`${DATA_SLOT}${DATA_SLOT}`, {})).toThrow("more than one");
  });

  test("refuses a page whose line would close the html fence", () => {
    expect(() => embed(`${page}\n  \`\`\`\n`, {})).toThrow("html fence");
  });

  test("allows backticks inside a line", () => {
    expect(() => embed(`${page}\n<code>\`\`\`js</code>`, {})).not.toThrow();
  });
});
