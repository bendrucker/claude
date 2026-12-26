import { slugify } from "../slugify";

// These options keep existing links to headings unchanged.
export const anchor = (heading: string) =>
  slugify(heading.trim(), { foldAccents: false, trimDashes: false, punctuation: "drop" });
