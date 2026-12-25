export interface SlugOptions {
  /** "hyphenate" treats punctuation as a word break; "drop" deletes it and keeps "_" and existing "-" (heading anchors). */
  punctuation?: "hyphenate" | "drop";
  /** Turn accented letters into their base letter ("è" -> "e"). */
  foldAccents?: boolean;
  /** Strip leading and trailing hyphens. */
  trimHyphens?: boolean;
}

// The defaults match blog post URLs. Changing what any caller passes changes its existing links.
export function slugify(
  text: string,
  { punctuation = "hyphenate", foldAccents = false, trimHyphens = false }: SlugOptions = {},
): string {
  let slug = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  slug = slug.toLowerCase();
  slug =
    punctuation === "drop"
      ? slug.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : slug.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
