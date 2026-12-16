/** A value `JSON.parse` can return. */
export type Json = string | number | boolean | null | Json[] | JsonObject;

/** A parsed JSON object, keyed by property name. */
export interface JsonObject {
  [key: string]: Json;
}
