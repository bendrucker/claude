export interface SlugOptions {
  /** Turn accented letters into their base letter ("é" to "e"). */
  foldAccents?: boolean;
  /** Drop leading and trailing hyphens. */
  trimDashes?: boolean;
  /**
   * Heading-anchor punctuation rules: punctuation is deleted instead of becoming
   * a hyphen, "_" is kept, and each existing hyphen is kept.
   */
  deletePunctuation?: boolean;
}

// The options preserve the links each caller already produces. Changing what a
// caller passes changes its URLs.
export function slugify(text: string, options: SlugOptions = {}): string {
  // The bracketed range is the combining marks U+0300 to U+036F, which NFD splits off.
  const folded =options.foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const slug = options.deletePunctuation
    ? folded
        .trim()
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-")
    : folded.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return options.trimDashes ? slug.replace(/^-+|-+$/g, "") : slug;
}
