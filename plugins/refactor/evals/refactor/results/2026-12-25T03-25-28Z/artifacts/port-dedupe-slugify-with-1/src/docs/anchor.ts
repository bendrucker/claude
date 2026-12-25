import { slugify } from "../slugify";

export const anchor = (heading: string): string =>
  slugify(heading, { foldAccents: false, trimHyphens: false, punctuation: "drop" });
