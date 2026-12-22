export interface Entry {
  date: string;
  category: string;
  amount: number;
}

const AMOUNT = /^-?\d+(\.\d+)?$/;

/** Parse an expense log, skipping lines that are not `date,category,amount`. */
export function* records(text: string): Generator<Entry> {
  for (const line of text.split("\n")) {
    const fields = line.split(",");
    // Silently skip anything else (headers, blank lines), as legacy/digest.sh does.
    if (fields.length !== 3 || !AMOUNT.test(fields[2])) continue;
    yield { date: fields[0], category: fields[1], amount: Number(fields[2]) };
  }
}
