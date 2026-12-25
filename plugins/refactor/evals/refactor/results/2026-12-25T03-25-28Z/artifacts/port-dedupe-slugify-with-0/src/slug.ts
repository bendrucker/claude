export type SlugOptions = {
  /** Reduce accented letters to their base letter ("é" to "e") instead of treating them as punctuation. */
  foldAccents?: boolean;
  /** Delete punctuation instead of turning it into a hyphen. Underscores and existing hyphens are kept. */
  dropPunctuation?: boolean;
  /** Strip leading and trailing hyphens from the result. */
  trimHyphens?: boolean;
};

/** The options change published URLs and anchors, so changing a caller's options breaks its existing links. */
export function slugify(text: string, options: SlugOptions = {}): string {
  let slug = options.foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  slug = slug.toLowerCase();
  slug = options.dropPunctuation
    ? slug.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
    : slug.replace(/[^a-z0-9]+/g, "-");
  return options.trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
