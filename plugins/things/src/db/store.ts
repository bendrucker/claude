import type { Database } from "bun:sqlite";
import { openDatabase } from "./schema";

let shared: Database | null = null;

/** The live store, opened on first use and held for the process lifetime. */
export function thingsDatabase(): Database {
  shared ??= openDatabase();
  return shared;
}
