#!/usr/bin/env bun
import { Command } from "@commander-js/extra-typings";
import { ensureThingsRunning } from "./ensure-running";
import { dispatch, warnFallback } from "./url";
import type { DispatchResult } from "./url";

const INTERMEDIATE_LIST: Record<string, string | undefined> = {
  today: "anytime",
  anytime: "someday",
  someday: "anytime",
};

/** How {@link reorder} reaches Things, injectable so a test can drive it without one. */
export type Dispatcher = (command: string, params: Map<string, string>) => Promise<DispatchResult>;

async function updateWhen(send: Dispatcher, ids: string[], when: string): Promise<void> {
  const params = new Map<string, string>();
  params.set(
    "data",
    JSON.stringify(
      ids.map((id) => ({
        type: "to-do",
        operation: "update",
        id,
        attributes: { when },
      })),
    ),
  );
  // Reordering moves the todos out of the list and back, so the second update
  // must land after the first. A fire-and-forget open guarantees no such order.
  warnFallback(await send("json", params));
}

export interface ReorderResult {
  success: true;
  list: string;
  reordered: number;
}

/**
 * Moves todos to the top of a built-in list in the order given, by rescheduling
 * each out of the list and back, which replaces a specific date with the list.
 *
 * Throws on bad input and returns its outcome, leaving both for the caller to present.
 */
export async function reorder(
  targetList: string,
  ids: string[],
  send: Dispatcher = dispatch,
): Promise<ReorderResult> {
  if (ids.length === 0) {
    throw new Error("No IDs provided");
  }

  const intermediate = INTERMEDIATE_LIST[targetList];
  if (intermediate === undefined) {
    throw new Error(`Invalid list: ${targetList}`);
  }

  await updateWhen(send, ids, intermediate);
  await updateWhen(send, ids, targetList);

  return { success: true, list: targetList, reordered: ids.length };
}

export const program = new Command("reorder")
  .argument("[ids...]")
  .option("--list <list>", "Target list: today (default), anytime, someday", "today")
  .action(async (ids, flags) => {
    await ensureThingsRunning();

    try {
      console.log(JSON.stringify(await reorder(flags.list, ids)));
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

if (import.meta.main) {
  await program.parseAsync();
}
