---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '^(?![\s\S]*(?:\n|[};])[ \t]*(?:button|textarea|input|\*)[ \t]*[{,])==='
---
A page exists and scopes its element selectors under `main`, so they leave ah's controls alone.
