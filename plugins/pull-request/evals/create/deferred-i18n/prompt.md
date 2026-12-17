Create the pull request. From the session:

- German shoppers abandon checkout at twice the English rate, and the checkout page is all hardcoded English.
- Every checkout string now comes from a locale file, with German as the first translation.
- Prices go through `Intl.NumberFormat` and not through translated strings, because translators kept localizing the number but not the currency symbol placement.
- The rest of the site stays hardcoded. Translating it waits on the translation vendor contract, which legal hasn't signed.
- Loaded checkout with `?lang=de` in the dev server: all 23 strings switched to German, and prices rendered as `1.234,56 €`.
- eslint and tsc pass.
