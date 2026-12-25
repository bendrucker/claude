/**
 * - "url": folds accents and trims edge hyphens.
 * - "legacy-url": does neither, so existing blog URLs keep resolving.
 * - "anchor": heading fragments. Drops punctuation instead of hyphenating it, and keeps underscores.
 */
export type SlugStyle = "url" | "legacy-url" | "anchor";

export function slugify(text: string, style: SlugStyle = "url"): string {
  if (style === "anchor") {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-");
  }
  const clean = style === "url";
  // The Combining Diacritical Marks block, escaped because the characters themselves are invisible.
  const marks = new RegExp("[\\u0300-\\u036f]", "g");
  const source = clean ? text.normalize("NFD").replace(marks, "") : text;
  const slug = source.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return clean ? slug.replace(/^-+|-+$/g, "") : slug;
}
