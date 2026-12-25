type SlugOptions = {
  /**
   * Keep links that are already published stable: accented letters are not
   * folded to their base letter, and hyphens at either end are not trimmed.
   */
  preservePublished?: boolean;
  /**
   * Slug a heading for an in-page anchor: punctuation is dropped instead of
   * becoming a hyphen, and existing hyphens and underscores are kept.
   */
  headingAnchor?: boolean;
};

export function slugify(
  text: string,
  { preservePublished = false, headingAnchor = false }: SlugOptions = {},
): string {
  const folded = preservePublished ? text : text.normalize("NFD").replace(/[\u{300}-\u{36f}]/gu, "");
  const lower = folded.toLowerCase();
  const slug = headingAnchor
    ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
    : lower.replace(/[^a-z0-9]+/g, "-");
  return preservePublished ? slug : slug.replace(/^-+|-+$/g, "");
}
