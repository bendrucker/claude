import { slugify } from "../slugify";

// Existing #fragment links depend on these options.
export const anchor = (heading: string) =>
  slugify(heading, { foldAccents: false, trimDashes: false, punctuation: "drop" });
