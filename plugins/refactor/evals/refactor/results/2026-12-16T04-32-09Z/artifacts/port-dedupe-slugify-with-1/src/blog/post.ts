import { slugify } from "../lib/slug";
export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title)}`;
