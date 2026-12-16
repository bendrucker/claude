import { detectMux } from "../../dispatch/scripts/dispatch";
import type { Mux } from "../../dispatch/scripts/dispatch";
import { CloseError, errorText } from "./errors";
import type { Muxer, MuxContext } from "./muxer";
import { rex } from "./rex";

export function hostMuxer(context: MuxContext): Muxer {
  let kind: Mux;
  try {
    kind = detectMux(context.env);
  } catch (error) {
    throw new CloseError(errorText(error), 2);
  }
  if (kind === "bg") {
    throw new CloseError("no multiplexer hosts this session", 2);
  }
  return rex(context);
}
