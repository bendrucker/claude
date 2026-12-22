import { slugify } from "../text/slugify";
export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title)}`;
