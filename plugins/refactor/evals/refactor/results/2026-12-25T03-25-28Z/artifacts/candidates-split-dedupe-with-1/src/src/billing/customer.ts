const customerKey = (address: string): string => {
  const lower = address.trim().toLowerCase();
  const i = lower.lastIndexOf("@");
  const domain = lower.slice(i + 1);
  let user = lower.slice(0, i);
  if (domain === "gmail.com") {
    const plus = user.indexOf("+");
    if (plus >= 0) user = user.slice(0, plus);
    user = user.replace(/\./g, "");
  }
  return user + "@" + domain;
};

export function findCustomer(address: string, byKey: Map<string, string>): string | undefined {
  return byKey.get(customerKey(address));
}
