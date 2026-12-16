#!/usr/bin/env bun

// Prints the limits the PR-body hook enforces, so a draft fits them before the
// hook rejects it.

import { LIMIT_KEYS, LIMIT_LABELS, LIMITS } from "./structure";

export function bodyLimits(): string {
  const lines = LIMIT_KEYS.map((key) => `- ${LIMIT_LABELS[key]}: ${LIMITS[key]}`);
  return ["The PR body hook rejects a body that exceeds any of these limits:", ...lines].join("\n");
}

if (import.meta.main) {
  console.log(bodyLimits());
}
