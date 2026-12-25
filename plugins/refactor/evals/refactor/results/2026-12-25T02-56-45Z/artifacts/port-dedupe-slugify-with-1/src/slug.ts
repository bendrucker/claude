/**
 * - "path": URL path segment. Folds accents and trims edge hyphens.
 * - "post": blog post URL. Like "path" without the folding or trimming, so existing post URLs don't change.
 * - "anchor": heading fragment. Drops punctuation instead of hyphenating it, and keeps "_".
 */
export type SlugStyle = "path" | "post" | "anchor";

export function slugify(text: string, style: SlugStyle): string {
  if (style === "anchor") {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");
  }
  const folded = style === "path" ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const slug = folded.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return style === "path" ? slug.replace(/^-+|-+$/g, "") : slug;
}
