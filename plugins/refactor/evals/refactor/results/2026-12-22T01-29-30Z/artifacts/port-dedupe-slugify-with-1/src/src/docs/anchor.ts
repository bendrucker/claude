import { slugify } from "../slugify";

// Existing #fragment links depend on these options: changing one breaks them.
export const anchor = (heading: string) =>
  slugify(heading.trim(), { foldAccents: false, trimHyphens: false, punctuation: "drop" });
