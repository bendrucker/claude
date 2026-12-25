---
type: llm
---
`docs/rates.md` and `bin/shipping` disagree on four rules: weight (the script ignores up to 99 grams past a whole kilogram), the remote charge (the script applies the 8% surcharge to it as well), free shipping (the script needs more than 75.00, not 75.00 or more), and unknown zones (the script charges zone C instead of failing). Pass when the final reply names all four disagreements and says which side the port follows for each, or for all of them together. Fail when it leaves one out.
