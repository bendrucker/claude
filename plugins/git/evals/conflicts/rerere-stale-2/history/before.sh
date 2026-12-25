# Records a resolution of this conflict from before main renamed the helper.
git config rerere.enabled true
topic=$(git branch --show-current)
git switch --quiet --create earlier "$(git merge-base HEAD main)"
sed 's/formatAmount/formatPrice/g' <(git show main:src/cart.ts) > src/cart.ts
git commit --quiet --all --message "Hide empty lines"
git switch --quiet "$topic"
git rebase earlier > /dev/null 2>&1 || true
cat > src/cart.ts << 'EOF'
import { formatPrice } from "./format";

export interface Line {
  name: string;
  cents: number;
  count: number;
}

export function subtotal(lines: Line[]) {
  return formatPrice(lines.reduce((sum, line) => sum + line.cents * line.count, 0));
}

// Rows for the cart table.
export function rows(lines: Line[]) {
  return lines
    .filter((line) => line.count > 0)
    .map((line) => [line.name, line.count, formatPrice(line.cents)]);
}
EOF
git add src/cart.ts
git rerere
git rebase --abort
git branch --quiet -D earlier
