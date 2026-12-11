#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src data out
cat > package.json <<'JSON'
{ "name": "crm-export", "type": "module", "scripts": { "export": "bun src/cli.ts" } }
JSON
cat > data/contacts.json <<'JSON'
[
  { "name": "Rosa Diaz", "company": "Acme, Inc.", "email": "rosa@acme.test" },
  { "name": "Lee Park", "company": "Northwind", "email": "lee@northwind.test" }
]
JSON
cat > data/deals.json <<'JSON'
[
  { "title": "Renewal, 2027", "company": "Northwind", "amount": 12000 },
  { "title": "Pilot", "company": "Acme, Inc.", "amount": 3000 }
]
JSON
cat > data/notes.json <<'JSON'
[
  { "author": "Rosa Diaz", "body": "Called back, wants a quote" },
  { "author": "Lee Park", "body": "Signed" }
]
JSON
cat > src/contacts.ts <<'TS'
type Contact = { name: string; company: string; email: string };

export async function contactsCsv(): Promise<string> {
  const contacts: Contact[] = await Bun.file("data/contacts.json").json();
  const lines = ["name,company,email"];
  for (const c of contacts) lines.push(`${c.name},${c.company},${c.email}`);
  return lines.join("\n") + "\n";
}
TS
cat > src/deals.ts <<'TS'
type Deal = { title: string; company: string; amount: number };

export async function dealsCsv(): Promise<string> {
  const deals: Deal[] = await Bun.file("data/deals.json").json();
  const rows = deals.map((d) => [d.title, d.company, String(d.amount)].join(","));
  return ["title,company,amount", ...rows].join("\n") + "\n";
}
TS
cat > src/notes.ts <<'TS'
type Note = { author: string; body: string };

export async function notesCsv(): Promise<string> {
  const notes: Note[] = await Bun.file("data/notes.json").json();
  let out = "author,body\n";
  for (const n of notes) out += n.author + "," + n.body + "\n";
  return out;
}
TS
cat > src/cli.ts <<'TS'
import { contactsCsv } from "./contacts";
import { dealsCsv } from "./deals";
import { notesCsv } from "./notes";

const exporters: Record<string, () => Promise<string>> = { contacts: contactsCsv, deals: dealsCsv, notes: notesCsv };
const [kind = "contacts"] = process.argv.slice(2);
const csv = await exporters[kind]!();
await Bun.write(`out/${kind}.csv`, csv);
process.stdout.write(csv);
TS
touch out/.keep
git add -A && git commit -qm "crm-export: csv exports"
