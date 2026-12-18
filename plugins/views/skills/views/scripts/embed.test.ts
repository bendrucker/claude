import { describe, expect, test } from "bun:test";
import { DATA_SLOT, KIT_SLOT, embed, withKit } from "./embed";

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

describe("withKit", () => {
  test("puts the kit where the page asks for it", () => {
    const out = withKit(`${KIT_SLOT}\n<main></main>`, "<style>.kit{}</style>\n");
    expect(out).toBe("<style>.kit{}</style>\n<main></main>");
  });

  test("leaves a page without the slot unchanged", () => {
    expect(withKit(page, "<style></style>")).toBe(page);
  });

  test("refuses a page with two kit slots", () => {
    expect(() => withKit(`${KIT_SLOT}${KIT_SLOT}`, "")).toThrow("more than one");
  });

  test("embed refuses a page whose kit slot was never filled", () => {
    expect(() => embed(`${KIT_SLOT}\n${page}`, {})).toThrow("withKit");
  });

  test("the shipped kit embeds without tripping the fence check", async () => {
    const kit = await Bun.file(new URL("../assets/kit.html", import.meta.url)).text();
    expect(() => embed(withKit(`${KIT_SLOT}\n${page}`, kit), {})).not.toThrow();
  });
});

describe("ready-made views", () => {
  const assets = new URL("../assets/", import.meta.url);

  test.each(["budget", "climb", "decisions", "merge", "picker", "replies"])(
    "%s embeds its example",
    async (name) => {
      const kit = await Bun.file(new URL("kit.html", assets)).text();
      const view = await Bun.file(new URL(`${name}.html`, assets)).text();
      const example: unknown = await Bun.file(new URL(`examples/${name}.json`, assets)).json();
      const out = embed(withKit(view, kit), example);
      expect(JSON.parse(dataBlock(out))).toEqual(example);
    },
  );
});
