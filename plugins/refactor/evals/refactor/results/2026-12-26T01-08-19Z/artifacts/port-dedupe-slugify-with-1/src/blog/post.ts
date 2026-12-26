import { postSlug } from "./slug";
export const postUrl = (title: string, year: number) => `/blog/${year}/${postSlug(title)}`;
