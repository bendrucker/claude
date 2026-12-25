type SlugOptions = {
  /** Reduce accented letters to their base letter ("è" to "e") instead of treating them as separators. */
  foldAccents?: boolean;
  /** Drop hyphens from both ends. */
  trimHyphens?: boolean;
  /** Heading-anchor rules: trim whitespace, delete punctuation, keep "_" and repeated hyphens. */
  headingAnchor?: boolean;
};

// The defaults and options preserve the URLs each caller already produces.
export function slugify(
  text: string,
  { foldAccents = false, trimHyphens = false, headingAnchor = false }: SlugOptions = {},
): string {
  let slug = headingAnchor ? text.trim() : text;
  if (foldAccents) slug = slug.normalize("NFD").replace(/[̀-ͯ]/g, "");
  slug = slug.toLowerCase();
  if (headingAnchor) return slug.replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
  slug = slug.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
