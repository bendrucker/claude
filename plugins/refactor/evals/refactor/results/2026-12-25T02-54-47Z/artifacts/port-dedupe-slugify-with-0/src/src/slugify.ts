/**
 * - `url`: accents folded to ASCII, no leading or trailing hyphens.
 * - `published-blog-url`: neither of those, because existing blog URLs were
 *   generated that way and changing the output would break links to them.
 * - `heading-anchor`: punctuation is dropped rather than hyphenated, and
 *   underscores and existing hyphens are kept.
 */
export type SlugTarget = "url" | "published-blog-url" | "heading-anchor";

export function slugify(text: string, target: SlugTarget = "url"): string {
  if (target === "heading-anchor") {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");
  }

  const hyphenate = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (target === "published-blog-url") return hyphenate(text);

  const folded = text.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return hyphenate(folded).replace(/^-+|-+$/g, "");
}
