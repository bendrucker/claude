// Which structure limits a body breaks once Ben's review and the PR's current
// body are accounted for. The lookups run only for a body over the defaults,
// so a body within them doesn't cost a file read or a CLI call.

import { exceededLimits, measureStructure } from "./structure";
import type { ExceededLimit } from "./structure";

/** Why a body over the default limits passed. */
export type Waiver = "endorsed" | "current-body";

export interface LimitsVerdict {
  exceeded: ExceededLimit[];
  waiver: Waiver | null;
}

export interface WaiverSources {
  /** Whether Ben approved exactly this body. */
  endorsed: (body: string) => Promise<boolean>;
  /** The body the command replaces on the PR, or null when there is none to read. */
  currentBody: () => Promise<string | null>;
}

export async function judgeLimits(body: string, sources: WaiverSources): Promise<LimitsVerdict> {
  const structure = measureStructure(body);
  const exceeded = exceededLimits(structure);
  if (exceeded.length === 0) {
    return { exceeded, waiver: null };
  }
  if (await sources.endorsed(body)) {
    return { exceeded: [], waiver: "endorsed" };
  }
  const current = await sources.currentBody();
  if (current === null) {
    return { exceeded, waiver: null };
  }
  const raised = exceededLimits(structure, measureStructure(current));
  return { exceeded: raised, waiver: raised.length === 0 ? "current-body" : null };
}
