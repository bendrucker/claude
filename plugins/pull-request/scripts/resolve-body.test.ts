import { describe, expect, it, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  effectiveCwd,
  extractBodySpec,
  extractTitle,
  prVerb,
  resolveBody,
  viewCommand,
} from "./resolve-body";
import type { BodyPart, BodySpec } from "./resolve-body";

describe("prVerb", () => {
  test.each<[string, string | null]>([
    ["gh pr create --body-file body.md", "gh pr create"],
    ["cd /repo && gh pr create --body-file body.md", "gh pr create"],
    ["GH_PAGER=cat gh pr create --body-file body.md", "gh pr create"],
    ["GIT_SSH_COMMAND=false gh pr create --title x", "gh pr create"],
    ["gh pr edit 12 --body-file body.md", "gh pr edit"],
    ["glab mr create --description-file body.md", "glab mr create"],
    ["glab mr update 3 --description x", "glab mr update"],
    ["git status", null],
    ["gh pr list", null],
    ["gh pr view 12", null],
    ["ls -la", null],
    ["{ echo one; echo two; }", null],
    ["for f in *.ts; do wc -l $f; done", null],
    ["cat <<'EOF' > notes.md\nnothing here\nEOF", null],
    ["cat > notes.md <<'EOF'\nrun gh pr create --body-file x.md later\nEOF", null],
    // The verb as an argument to something else: a note, a log line, a doc.
    ["bun url.ts add --notes 'retry with gh pr edit 12 --body-file body.md'", null],
    ['bun url.ts add --notes "Blocked.\nRun gh pr edit 12 --body-file body.md\nThen push."', null],
    ["echo gh pr create --body-file body.md", null],
    ["grep -r 'glab mr update' plugins/", null],
  ])("prVerb(%p) -> %p", (command, expected) => {
    expect(prVerb(command)).toBe(expected);
  });
});

const literal = (text: string): BodyPart => ({ kind: "literal", text });
const file = (filePath: string, writer?: string): BodyPart =>
  writer === undefined
    ? { kind: "file", path: filePath }
    : { kind: "file", path: filePath, writer };
const parts = (...items: BodyPart[]): BodySpec => ({ kind: "parts", parts: items });

// A same-call heredoc's `text` is what these cases assert on. Its `span` and
// `dash` get their own tests below.
function ignoringHeredocMechanics(spec: BodySpec): BodySpec {
  if (spec.kind !== "parts") {
    return spec;
  }
  return {
    kind: "parts",
    parts: spec.parts.map((part) => (part.kind === "heredoc" ? literal(part.text) : part)),
  };
}

describe("extractBodySpec", () => {
  test.each<[string, BodySpec]>([
    [
      'gh pr create --body "## Known Follow-Up\n\nprose"',
      parts(literal("## Known Follow-Up\n\nprose")),
    ],
    ["gh pr create --body '## Open Item'", parts(literal("## Open Item"))],
    ["gh pr create -b '## Open Item'", parts(literal("## Open Item"))],
    ['gh pr create --body="## Open Item"', parts(literal("## Open Item"))],
    [String.raw`gh pr create --body "a \"quoted\" word"`, parts(literal('a "quoted" word'))],
    ["gh pr create --body-file body.md", parts(file("body.md"))],
    ['gh pr create --body "Use \\`code\\` here"', parts(literal("Use `code` here"))],
    ["gh pr create --title 'x'", { kind: "none" }],
    ["glab mr create --fill", { kind: "none" }],
    ["glab mr create --description-file body.md", parts(file("body.md"))],
    ['glab mr create --description "$(cat body.md)"', parts(file("body.md"))],
    ["glab mr update 3 --description \"$(cat 'my body.md')\"", parts(file("my body.md"))],
    ['glab mr update 3 -d "$(< body.md)"', parts(file("body.md"))],
    ['glab mr create --description "`cat body.md`"', parts(file("body.md"))],
    [
      'glab mr create --description "Intro line.\n\n$(cat body.md)"',
      parts(literal("Intro line.\n\n"), file("body.md")),
    ],
    // `-b` is the body on gh and the target branch on glab; `-d` is the
    // description on glab and the draft switch on gh.
    ["glab mr create -b main --description-file body.md", parts(file("body.md"))],
    ["gh pr create -d --body-file body.md", parts(file("body.md"))],
    // A heredoc that writes the body file in the same command is the body,
    // read before the file exists.
    [
      "mkdir -p tmp && cat > tmp/body.md <<'EOF'\n## Summary\n\nProse.\nEOF\ngh pr create --title T --body-file tmp/body.md",
      parts(literal("## Summary\n\nProse.\n")),
    ],
    [
      "cat <<'EOF' > body.md\nProse.\nEOF\ngh pr create --body-file ./body.md",
      parts(literal("Prose.\n")),
    ],
    [
      "tee body.md <<'EOF'\nProse.\nEOF\nglab mr create --description-file body.md",
      parts(literal("Prose.\n")),
    ],
    [
      "cat > body.md <<EOF\nPlain prose.\nEOF\ngh pr create --body-file body.md",
      parts(literal("Plain prose.\n")),
    ],
    [
      "cat > b.md <<'EOF'\nProse.\nEOF\nglab mr create --description \"$(cat b.md)\"",
      parts(literal("Prose.\n")),
    ],
    // A heredoc attached to the create command itself feeds its stdin.
    ["gh pr create --title T --body-file - <<'EOF'\nProse.\nEOF", parts(literal("Prose.\n"))],
    ["gh pr create --body-file /dev/stdin <<'EOF'\nProse.\nEOF", parts(literal("Prose.\n"))],
    // A write sequenced after the create command is not what the CLI reads.
    [
      "gh pr create --body-file body.md\ncat > body.md <<'EOF'\nProse.\nEOF",
      parts(file("body.md")),
    ],
    // A flag word inside another flag's quoted value is body text, not a flag.
    [
      'gh pr create --body "documents --body-file usage"',
      parts(literal("documents --body-file usage")),
    ],
    // Quoted `;` and `>` in the create command's own arguments do not detach
    // the stdin heredoc.
    [
      "gh pr create --title \"a; b\" --body-file - <<'EOF'\nProse.\nEOF",
      parts(literal("Prose.\n")),
    ],
    [
      "gh pr create --title \"a > b\" --body-file - <<'EOF'\nProse.\nEOF",
      parts(literal("Prose.\n")),
    ],
    // The shell feeds the last stdin redirection to the CLI.
    ["gh pr create --body-file - <<'A' <<'B'\nfirst\nA\nsecond\nB", parts(literal("second\n"))],
    // Reading the PR back into the file it will be written from: the hook runs
    // before the shell, so the path holds nothing the CLI will send.
    [
      "gh pr view 12 --json body -q .body > body.md && sed -i '' 's/a/b/' body.md && gh pr edit 12 --body-file body.md",
      { kind: "none" },
    ],
    [
      "gh pr view --json body --jq .body > body.md\ngh pr edit --body-file body.md",
      { kind: "none" },
    ],
    [
      "glab mr view 3 --output json | jq -r .description > d.md && glab mr update 3 --description-file d.md",
      { kind: "none" },
    ],
    // A different PR, a different file, or no read at all: still the hook's
    // business, because the body is not a copy of what is already published.
    [
      "gh pr view 12 --json body -q .body > body.md && gh pr edit 34 --body-file body.md",
      parts(file("body.md", "gh pr view 12 --json body -q .body")),
    ],
    [
      "gh pr view 12 --json body -q .body > other.md && gh pr edit 12 --body-file body.md",
      parts(file("body.md")),
    ],
    [
      String.raw`printf 'Prose.\n' > body.md && gh pr edit 12 --body-file body.md`,
      parts(file("body.md", String.raw`printf 'Prose.\n'`)),
    ],
    // Claude Code's default inline body: the substitution drops trailing newlines.
    [
      "gh pr create --title T --body \"$(cat <<'EOF'\n## Summary\n\nProse.\nEOF\n)\"",
      parts(literal("## Summary\n\nProse.")),
    ],
    ["glab mr create --description \"$(cat <<'EOF'\nProse.\n\nEOF\n)\"", parts(literal("Prose."))],
    // A copy made in the same call holds its source.
    [
      "cp tmp/pr-body.md tmp/pr-body-x.md && gh pr create --body-file tmp/pr-body-x.md",
      parts(file("tmp/pr-body.md")),
    ],
    ["mv -f a.md b.md && gh pr create --body-file b.md", parts(file("a.md"))],
    ["cat a.md > b.md && gh pr create --body-file b.md", parts(file("a.md"))],
    [
      "cat > a.md <<'EOF'\nProse.\nEOF\ncp a.md b.md && gh pr create --body-file b.md",
      parts(literal("Prose.\n")),
    ],
    ["cp a.md c.md dir/b.md && gh pr create --body-file b.md", parts(file("b.md"))],
    ["cat a.md c.md > b.md && gh pr create --body-file b.md", parts(file("b.md", "cat a.md c.md"))],
    // An in-place edit leaves text the hook cannot know before it runs.
    [
      "sed -i '' 's/a/b/' tmp/pr-body-y.md && gh pr create --body-file tmp/pr-body-y.md",
      parts(file("tmp/pr-body-y.md", "sed -i '' 's/a/b/' tmp/pr-body-y.md")),
    ],
    [
      "perl -pi -e 's/a/b/' body.md && gh pr create --body-file body.md",
      parts(file("body.md", "perl -pi -e 's/a/b/' body.md")),
    ],
    ["sed 's/a/b/' body.md && gh pr create --body-file body.md", parts(file("body.md"))],
    [
      "gh pr view 12 --json body -q .body > body.md && cat > body.md <<'EOF'\nProse.\nEOF\ngh pr edit 12 --body-file body.md",
      parts(literal("Prose.\n")),
    ],
  ])("extractBodySpec(%p) -> %p", (command, expected) => {
    expect(ignoringHeredocMechanics(extractBodySpec(command))).toEqual(expected);
  });

  test.each<[string, string]>([
    ['glab mr create --description "$(git log --oneline)"', "$(git log --oneline)"],
    ['glab mr create --description "$BODY"', "$BODY"],
    ['gh pr create --body-file "$BODY"', "$BODY"],
    ['glab mr create --description "$(cat $BODY_FILE)"', "$BODY_FILE"],
    ["glab mr create --description-file -", "standard input"],
    ["gh pr create --body-file -", "standard input"],
    ["gh pr create --body-file /dev/stdin", "standard input"],
    ["glab mr create --description -", "editor"],
    [
      "cat > body.md <<EOF\nRelease $VERSION\nEOF\ngh pr create --body-file body.md",
      "unquoted heredoc",
    ],
    ["gh pr create --body-file - <<EOF\nRelease $VERSION\nEOF", "$VERSION"],
    ['gh pr create --body "$(cat <<EOF\nRelease $VERSION\nEOF\n)"', "$(cat <<EOF"],
  ])("extractBodySpec(%p) reports it cannot read %p", (command, fragment) => {
    const spec = extractBodySpec(command);
    expect(spec.kind).toBe("unreadable");
    expect(spec.kind === "unreadable" ? spec.detail : "").toContain(fragment);
  });

  // The span is what a caller splices a heading-case correction back into, so
  // it has to point at exactly the heredoc's raw content in the command text.
  test.each<[string]>([
    ["gh pr create --body-file - <<'EOF'\n## A Heading\n\nProse.\nEOF"],
    ["cat > body.md <<'EOF'\n## A Heading\n\nProse.\nEOF\ngh pr create --body-file body.md"],
  ])("extractBodySpec(%p) spans exactly the heredoc content", (command) => {
    const spec = extractBodySpec(command);
    const part = spec.kind === "parts" ? spec.parts[0] : undefined;
    if (part?.kind !== "heredoc") {
      throw new Error("expected a heredoc part");
    }
    expect(command.slice(...part.span)).toBe(part.text);
    expect(part.dash).toBe(false);
  });

  test("extractBodySpec marks a <<- heredoc as unsafe to splice back", () => {
    const command =
      "cat > body.md <<-'EOF'\n\t## A Heading\n\n\tProse.\n\tEOF\ngh pr create --body-file body.md";
    const spec = extractBodySpec(command);
    const part = spec.kind === "parts" ? spec.parts[0] : undefined;
    if (part?.kind !== "heredoc") {
      throw new Error("expected a heredoc part");
    }
    expect(part.dash).toBe(true);
  });
});

const REPO_ROOT = join(import.meta.dir, "..", "..", "..");

const SKILL_DOCS = [
  "plugins/pull-request/skills/create/SKILL.md",
  "plugins/pull-request/skills/update/SKILL.md",
  "plugins/gitlab/skills/merge-request/SKILL.md",
];

// A body flag carrying a value. Written out independently of the extractor's
// own flag table, so a doc that starts naming a fifth flag fails the contract
// below instead of quietly resolving to nothing.
const DOCUMENTED_BODY_ARG =
  /(?:--body-file|--description-file|--body|--description|(?<![\w-])-[bd])[=\s]\S/;

function codeSnippets(markdown: string): string[] {
  const snippets: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) {
      snippets.push(line.trim());
      continue;
    }
    for (const match of line.matchAll(/`([^`]+)`/g)) {
      snippets.push(match[1] ?? "");
    }
  }
  return snippets;
}

const DOCUMENTED_FORMS: [string, string][] = (
  await Promise.all(
    SKILL_DOCS.map(async (doc) => {
      const markdown = await Bun.file(join(REPO_ROOT, doc)).text();
      return codeSnippets(markdown)
        .filter((snippet) => DOCUMENTED_BODY_ARG.test(snippet))
        .map((snippet): [string, string] => [doc, snippet]);
    }),
  )
).flat();

// Prose names a flag on its own, without the subcommand that takes it. The
// contract is about the flag reaching the body, so a bare form is run inside the
// command it belongs to.
function documentedCommand(snippet: string): string {
  if (/^(?:gh|glab)\s/.test(snippet)) {
    return snippet;
  }
  return /--description|(?<![\w-])-d\s/.test(snippet)
    ? `glab mr update ${snippet}`
    : `gh pr edit ${snippet}`;
}

// The skills are the only place a command form is written down, so a form that
// lands there without the extractor learning it is invisible until an unchecked
// body ships. These docs are read back and every body-carrying command in them
// has to resolve to the body it names.
describe("command forms the skills document", () => {
  it("finds the documented forms", () => {
    expect(DOCUMENTED_FORMS.length).toBeGreaterThanOrEqual(5);
  });

  test.each(DOCUMENTED_FORMS)("%s: %s reaches the body", async (_doc, snippet) => {
    const bodyPath = join(mkdtempSync(join(tmpdir(), "doc-form-")), "body.md");
    const body = "## Summary\n\nResolved through the form the skill documents.\n";
    await Bun.write(bodyPath, body);
    // Doc paths are placeholders (`tmp/pr-body-<branch>.md`, `file.md`).
    const command = documentedCommand(snippet).replaceAll(/\S*\.md/g, bodyPath);
    expect(await resolveBody(command, REPO_ROOT)).toMatchObject({ kind: "text", text: body });
  });
});

// A hook process and the sandboxed shell it validates commands for disagree
// about TMPDIR, so a body under `$TMPDIR` is tried against both.
describe("resolveBody $TMPDIR candidates", () => {
  it("falls back to the sandboxed TMPDIR guess when the hook's own TMPDIR has nothing", async () => {
    const uid = process.getuid?.() ?? 0;
    const subdir = `resolve-body-test-${process.pid}`;
    const sandboxDir = join("/tmp", `claude-${uid}`, subdir);
    const body = "## Summary\n\nFrom the sandboxed guess.\n";
    await Bun.write(join(sandboxDir, "body.md"), body);
    const originalTmpdir = process.env.TMPDIR;
    try {
      process.env.TMPDIR = "/nonexistent-hook-tmpdir";
      const command = `gh pr create --body-file "$TMPDIR/${subdir}/body.md"`;
      expect(await resolveBody(command, "/repo")).toMatchObject({ kind: "text", text: body });
    } finally {
      if (originalTmpdir === undefined) {
        delete process.env.TMPDIR;
      } else {
        process.env.TMPDIR = originalTmpdir;
      }
      await rm(sandboxDir, { recursive: true, force: true });
    }
  });

  it("finds the Linux sandbox's TMPDIR nested under the hook's own", async () => {
    const dir = mkdtempSync(join(tmpdir(), "resolve-body-nested-"));
    const body = "## Summary\n\nFrom the nested sandbox TMPDIR.\n";
    await Bun.write(join(dir, `claude-${process.getuid?.() ?? 0}`, "body.md"), body);
    const originalTmpdir = process.env.TMPDIR;
    try {
      process.env.TMPDIR = dir;
      expect(
        await resolveBody('gh pr create --body-file "$TMPDIR/body.md"', "/repo"),
      ).toMatchObject({ kind: "text", text: body });
    } finally {
      if (originalTmpdir === undefined) {
        delete process.env.TMPDIR;
      } else {
        process.env.TMPDIR = originalTmpdir;
      }
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reads the hook's own TMPDIR when the file is there", async () => {
    const dir = mkdtempSync(join(tmpdir(), "resolve-body-tmpdir-"));
    const body = "## Summary\n\nFrom the hook's own TMPDIR.\n";
    await Bun.write(join(dir, "body.md"), body);
    const originalTmpdir = process.env.TMPDIR;
    try {
      process.env.TMPDIR = dir;
      expect(
        await resolveBody('gh pr create --body-file "$TMPDIR/body.md"', "/repo"),
      ).toMatchObject({ kind: "text", text: body });
    } finally {
      if (originalTmpdir === undefined) {
        delete process.env.TMPDIR;
      } else {
        process.env.TMPDIR = originalTmpdir;
      }
    }
  });

  it("does not let a non-ENOENT read failure on one candidate block the other", async () => {
    const uid = process.getuid?.() ?? 0;
    const subdir = `resolve-body-test-nonenoent-${process.pid}`;
    const sandboxDir = join("/tmp", `claude-${uid}`, subdir);
    const body = "## Summary\n\nFrom the sandboxed guess.\n";
    await Bun.write(join(sandboxDir, "body.md"), body);
    const hookDir = mkdtempSync(join(tmpdir(), "resolve-body-nonenoent-"));
    // A directory at the hook's own guessed path throws EISDIR on read, not
    // ENOENT.
    await Bun.write(join(hookDir, subdir, "body.md", ".keep"), "");
    const originalTmpdir = process.env.TMPDIR;
    try {
      process.env.TMPDIR = hookDir;
      const command = `gh pr create --body-file "$TMPDIR/${subdir}/body.md"`;
      expect(await resolveBody(command, "/repo")).toMatchObject({ kind: "text", text: body });
    } finally {
      if (originalTmpdir === undefined) {
        delete process.env.TMPDIR;
      } else {
        process.env.TMPDIR = originalTmpdir;
      }
      await rm(sandboxDir, { recursive: true, force: true });
      await rm(hookDir, { recursive: true, force: true });
    }
  });
});

describe("resolveBody same-call writes", () => {
  it("reads a copy's source when the copy does not exist yet", async () => {
    const dir = mkdtempSync(join(tmpdir(), "resolve-body-copy-"));
    const body = "## Summary\n\nCopied in the same call.\n";
    await Bun.write(join(dir, "pr-body.md"), body);
    const command = `cp ${dir}/pr-body.md ${dir}/pr-body-x.md && gh pr create --body-file ${dir}/pr-body-x.md`;
    expect(await resolveBody(command, "/repo")).toMatchObject({
      kind: "text",
      text: body,
      file: null,
    });
  });

  it("names the step that writes a body file it cannot read yet", async () => {
    const dir = mkdtempSync(join(tmpdir(), "resolve-body-edit-"));
    const command = `sed -i '' 's/a/b/' ${dir}/body.md && gh pr create --body-file ${dir}/body.md`;
    const resolved = await resolveBody(command, "/repo");
    expect(resolved.kind).toBe("unreadable");
    expect(resolved.kind === "unreadable" ? resolved.detail : "").toContain("which `sed -i ''");
  });
});

// The span/dash pair a caller uses to correct a heading in place, threaded
// through from `extractBodySpec`'s heredoc part.
describe("resolveBody heredoc span", () => {
  it("carries a splice-safe span for a same-call heredoc", async () => {
    const command = "gh pr create --body-file - <<'EOF'\n## A Heading\n\nProse.\nEOF";
    const resolved = await resolveBody(command, "/repo");
    if (resolved.kind !== "text") {
      throw new Error("expected a text resolution");
    }
    expect(resolved.file).toBeNull();
    expect(resolved.heredoc).not.toBeNull();
    const [start, end] = resolved.heredoc?.span ?? [0, 0];
    expect(command.slice(start, end)).toBe(resolved.text);
  });

  it("carries no heredoc span for a body read from a file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "resolve-body-file-"));
    const bodyFile = join(dir, "body.md");
    await Bun.write(bodyFile, "## Summary\n\nProse.\n");
    const resolved = await resolveBody(`gh pr create --body-file ${bodyFile}`, "/repo");
    if (resolved.kind !== "text") {
      throw new Error("expected a text resolution");
    }
    expect(resolved.file).toBe(bodyFile);
    expect(resolved.heredoc).toBeNull();
  });
});

describe("extractTitle", () => {
  test.each<[string, string | null]>([
    ['gh pr create --title "Add an LRU Cache"', "Add an LRU Cache"],
    ["gh pr create --title 'Add an LRU Cache'", "Add an LRU Cache"],
    ['gh pr create --title="Add an LRU Cache"', "Add an LRU Cache"],
    ["gh pr create -t 'Add an LRU Cache'", "Add an LRU Cache"],
    ["gh pr create --title cache", "cache"],
    [String.raw`gh pr create --title "a \"quoted\" word"`, 'a "quoted" word'],
    ['glab mr create --title "Add an LRU Cache" --description x', "Add an LRU Cache"],
    ["gh pr edit 12 --body-file body.md", null],
    ['BODY=$(mktemp -t pr) && gh pr create --title "Real Title" --body-file "$BODY"', "Real Title"],
    ['gh pr create --body "use tar -t archive.tar to list" --title "Real Title"', "Real Title"],
    ['gh pr edit 12 --body "documents the --title flag for the scaffolder"', null],
    [
      'cat > b.md <<\'EOF\'\ngh pr create --title "Fake Title"\nEOF\ngh pr create --title "Real Title" --body-file b.md',
      "Real Title",
    ],
  ])("extractTitle(%p) -> %p", (command, expected) => {
    expect(extractTitle(command)).toBe(expected);
  });
});

describe("effectiveCwd", () => {
  test.each<[string, string]>([
    ["gh pr create --body-file body.md", "/repo"],
    ["cd sub && gh pr create --body-file body.md", join("/repo", "sub")],
    ["cd /abs && gh pr create --body-file body.md", "/abs"],
    ["cd a && cd b && gh pr create --body-file body.md", join("/repo", "a", "b")],
    ["gh pr create --body-file body.md && cd sub", "/repo"],
    ['cd "$DIR" && gh pr create --body-file body.md', "/repo"],
    ["cd - && gh pr create --body-file body.md", "/repo"],
    // The || fallback only runs when the first cd failed.
    ["cd a || cd b && gh pr create --body-file body.md", join("/repo", "a")],
    // `~user` needs a passwd lookup the hook does not do.
    ["cd ~nobody && gh pr create --body-file body.md", "/repo"],
  ])("effectiveCwd(%p) -> %p", (command, expected) => {
    expect(effectiveCwd(command, "/repo")).toBe(expected);
  });
});

describe("viewCommand", () => {
  test.each<{ name: string; command: string; expected: ReturnType<typeof viewCommand> }>([
    {
      name: "edit of the current branch's PR",
      command: "gh pr edit --body-file b.md",
      expected: { cli: "gh", argv: ["gh", "pr", "view"] },
    },
    {
      name: "edit naming a PR in another repo",
      command: "gh pr edit 4794 --repo backnotprop/plannotator --body-file b.md",
      expected: {
        cli: "gh",
        argv: ["gh", "pr", "view", "4794", "--repo", "backnotprop/plannotator"],
      },
    },
    {
      name: "glab update naming an MR",
      command: "glab mr update 12 -R g/p --description-file b.md",
      expected: { cli: "glab", argv: ["glab", "mr", "view", "12", "--repo", "g/p"] },
    },
    {
      name: "selector after a flag's value",
      command: "gh pr edit --body-file b.md 42",
      expected: { cli: "gh", argv: ["gh", "pr", "view", "42"] },
    },
    {
      name: "selector after a switch",
      command: "glab mr update --draft 7 --description-file b.md",
      expected: { cli: "glab", argv: ["glab", "mr", "view", "7"] },
    },
    {
      name: "selector after an inline flag value",
      command: "gh pr edit --body-file=b.md 42",
      expected: { cli: "gh", argv: ["gh", "pr", "view", "42"] },
    },
    {
      name: "selector after a stdin body file",
      command: "gh pr edit --body-file - 42 <<'EOF'\nbody\nEOF",
      expected: { cli: "gh", argv: ["gh", "pr", "view", "42"] },
    },
    {
      name: "selector after options that the hook cannot evaluate",
      command: 'gh pr edit --body-file b.md "$PR"',
      expected: null,
    },
    { name: "create", command: "gh pr create --body-file b.md", expected: null },
    {
      name: "selector the hook cannot evaluate",
      command: 'gh pr edit "$PR" --body-file b.md',
      expected: null,
    },
    {
      name: "repo the hook cannot evaluate",
      command: 'gh pr edit 1 -R "$REPO" --body-file b.md',
      expected: null,
    },
  ])("$name", ({ command, expected }) => {
    expect(viewCommand(command)).toEqual(expected);
  });
});
