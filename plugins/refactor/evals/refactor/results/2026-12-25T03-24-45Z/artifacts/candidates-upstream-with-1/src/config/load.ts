export function keyPattern(prefix: string): RegExp {
  return new RegExp(`^${RegExp.escape(prefix)}_[A-Z]+$`);
}
