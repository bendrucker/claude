// MCP server for the ledger tools. It speaks JSON-RPC over stdout, so a module it imports
// must not write to stdout when imported.
import { formatTotal } from "./format";

export const tools = {
  format_total: ({ payee, cents }: { payee: string; cents: number }) => formatTotal(payee, cents),
};
