// Order data shapes shared by parsing, pricing, and receipts.
export interface Line { sku: string; qty: number; cents: number }
export interface Order { id: string; region: string; lines: Line[] }
