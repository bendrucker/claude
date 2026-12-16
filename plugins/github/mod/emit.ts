import type { EngineInterface } from "claude-code";

export const MOD = "github";

// Event detail carries domain interfaces, which have no index signature to match `Json`.
export function emit(
  $: EngineInterface,
  event: string,
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type
  detail: Record<string, unknown>,
  ok = true,
): void {
  void $.modEvents.emit({ mod: MOD, event, ok, detail });
}
