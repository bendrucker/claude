export interface Entry {
  date: string;
  category: string;
  amount: number;
}

const AMOUNT = /^-?\d+(\.\d+)?$/;

/**
 * Parse an expense log, silently skipping lines that are not
 * `date,category,amount`: header rows and stray notes are normal in real logs.
 */
export function* records(text: string): Generator<Entry> {
  for (const line of text.split("\n")) {
    const fields = line.split(",");
    if (fields.length !== 3 || !AMOUNT.test(fields[2])) continue;
    yield { date: fields[0], category: fields[1], amount: Number(fields[2]) };
  }
}
