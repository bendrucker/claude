#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" fernway/shop-web
mkdir -p "$(dirname src/Checkout.tsx)"
cat > src/Checkout.tsx <<'EOF'
export function Checkout() {
  return <button>Place order</button>;
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc checkout-i18n
mkdir -p "$(dirname src/Checkout.tsx)"
cat > src/Checkout.tsx <<'EOF'
import { t } from './i18n';

export function Checkout() {
  return <button>{t('checkout.placeOrder')}</button>;
}
EOF
mkdir -p "$(dirname src/locales/de.json)"
cat > src/locales/de.json <<'EOF'
{
  "checkout.placeOrder": "Bestellung aufgeben"
}
EOF
git add -A && git commit -qm "checkout: move strings into locale files"
