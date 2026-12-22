import { slugify } from "../lib/slugify";
export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title)}`;
