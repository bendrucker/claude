export type SlugOptions = {
  /**
   * "url" turns each run of characters outside a-z and 0-9 into one "-".
   * "anchor" deletes punctuation, keeps "_" and "-", and turns whitespace into "-".
   */
  style?: "url" | "anchor";
  /** Turn "é" into "e" before anything else is replaced. */
  foldAccents?: boolean;
  /** Drop leading and trailing "-". */
  trimHyphens?: boolean;
};

export function slugify(text: string, { style = "url", foldAccents = false, trimHyphens = false }: SlugOptions = {}): string {
  const folded = foldAccents ? text.normalize("NFD").replace(/[̀-ͯ]/g, "") : text;
  const lower = folded.toLowerCase();
  const slug =
    style === "anchor"
      ? lower.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-")
      : lower.replace(/[^a-z0-9]+/g, "-");
  return trimHyphens ? slug.replace(/^-+|-+$/g, "") : slug;
}
