export type SlugOptions = {
  /** Keep the base letter of an accented one: "Crème" becomes "creme", not "cr-me". */
  foldAccents?: boolean;
  /** Remove leading and trailing hyphens. */
  trimHyphens?: boolean;
  /**
   * Heading anchors trim surrounding whitespace, keep "_" and "-", drop other
   * punctuation, and turn only whitespace into "-". Otherwise every run of
   * characters outside a-z and 0-9 becomes one "-".
   */
  headingAnchor?: boolean;
};

export function slugify(text: string, options: SlugOptions = {}): string {
  const { foldAccents = false, trimHyphens = false, headingAnchor = false } = options;
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug = headingAnchor
    ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
    : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
