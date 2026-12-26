import { slugify } from "../slugify";

// These options keep already published post URLs unchanged.
export const postSlug = (title: string) => slugify(title, { foldAccents: false, trimDashes: false });
