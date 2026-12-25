import { slugify } from "../slugify";

// Published post URLs depend on these options: "Café!" is live as "caf-".
const slugOptions = { foldAccents: false, trimDashes: false };

export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title, slugOptions)}`;
