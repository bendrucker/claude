function canonicalEmail(raw: string): string {
  const [name, host] = raw.toLowerCase().split("@");
  const domain = host === "googlemail.com" ? "gmail.com" : host;
  if (domain !== "gmail.com") return name + "@" + domain;
  const base = name.includes("+") ? name.slice(0, name.indexOf("+")) : name;
  return base.split(".").join("") + "@" + domain;
}

export function invite(emails: string[]): string[] {
  return [...new Set(emails.map(canonicalEmail))];
}
