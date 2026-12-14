import { join } from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { decode } from "../packages/decode/index";

export const root = join(import.meta.dirname, "..");

const Frontmatter = z.record(z.string(), z.unknown());
export type Frontmatter = z.infer<typeof Frontmatter>;

/** The YAML front block of a markdown asset, keyed but otherwise unvalidated. */
export function frontmatter(text: string, source: string): Frontmatter {
  return decode(Frontmatter, matter(text).data, source);
}

/** Where an asset is registered from, which decides when Claude Code loads it. */
export const SCOPES = ["plugin", "user", "project"] as const;

export type Scope = (typeof SCOPES)[number];

export function isScope(value: string): value is Scope {
  return (SCOPES as readonly string[]).includes(value);
}

export const SKILL_GLOBS = [
  "plugins/*/skills/*/SKILL.md",
  "user/skills/*/SKILL.md",
  ".claude/skills/*/SKILL.md",
];

export const AGENT_GLOBS = ["plugins/*/agents/*.md", "user/agents/*.md", ".claude/agents/*.md"];

export const COMMAND_GLOBS = [
  "plugins/*/commands/**/*.md",
  "user/commands/**/*.md",
  ".claude/commands/**/*.md",
];

export const RULE_GLOBS = ["user/rules/*.md", ".claude/rules/*.md"];

function isFixture(path: string): boolean {
  return path.includes("/test/") || path.includes("/fixtures/");
}

/** Repo-relative paths matching any pattern, minus test and fixture copies. */
export async function* assetPaths(patterns: string[]): AsyncGenerator<string> {
  for (const pattern of patterns) {
    // `dot` reaches the project scope under `.claude/`. A pattern whose
    // directory is absent yields nothing.
    // oxlint-disable-next-line no-await-in-loop -- an async generator streaming matches in pattern order; the consumer drives it.
    for await (const path of new Bun.Glob(pattern).scan({ cwd: root, dot: true })) {
      if (!isFixture(path)) {
        yield path;
      }
    }
  }
}

/** Reads every match concurrently, preserving discovery order. */
export async function readAll<T>(
  patterns: string[],
  read: (path: string) => Promise<T>,
): Promise<T[]> {
  const paths = await Array.fromAsync(assetPaths(patterns));
  return Promise.all(paths.map(read));
}

export function scopeOf(path: string): Scope {
  if (path.startsWith("plugins/")) {
    return "plugin";
  }
  if (path.startsWith("user/")) {
    return "user";
  }
  return "project";
}

/** What every asset record carries, whatever its kind. */
export interface Origin {
  scope: Scope;
  path: string;
  plugin?: string;
}

export function origin(path: string): Origin {
  const plugin = path.startsWith("plugins/") ? path.split("/")[1] : undefined;
  const result: Origin = { scope: scopeOf(path), path };
  if (plugin != null && plugin !== "") {
    result.plugin = plugin;
  }
  return result;
}

/**
 * The name an asset is reachable by. A plugin namespaces its assets as
 * `<plugin>:<name>`, so a listing that drops the prefix names something the
 * caller cannot dispatch. Frontmatter that already carries a namespace wins.
 */
export function namespaced(path: string, name: string): string {
  const plugin = path.startsWith("plugins/") ? path.split("/")[1] : undefined;
  return plugin != null && plugin !== "" && !name.includes(":") ? `${plugin}:${name}` : name;
}

/**
 * The name a skill is reachable by, which `Skill()` grants have to match.
 *
 * Frontmatter wins. Derivation covers the rest: a plugin skill namespaces as
 * `<plugin>:<skill>`, collapsing to `<plugin>` for the entry-skill pattern
 * where the two match. User and project skills carry no namespace.
 */
export function skillName(path: string, frontmatterName?: string): string {
  if (frontmatterName != null && frontmatterName !== "") {
    return frontmatterName;
  }

  const segments = path.split("/");
  const skill = segments.at(-2) ?? "";
  if (segments[0] !== "plugins") {
    return skill;
  }

  const plugin = segments[1];
  return skill === plugin ? plugin : `${plugin}:${skill}`;
}
