---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '^(?![\s\S]*(?:\.innerHTML\s*\+?=(?!\s*(?:""|''''|``)\s*[;\n])|\.outerHTML\s*=|insertAdjacentHTML\s*\())==='
---
A page exists and draws its data with `textContent` and `createElement`, so markup in a PR title or log line stays text. Clearing an element with `innerHTML = ""` is allowed.
