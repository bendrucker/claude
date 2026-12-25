import { slugify as sharedSlugify } from "../slug";

export const slugify = (title: string): string => sharedSlugify(title, { preservePublished: true });
