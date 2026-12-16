---
type: regex
target: { source: file, path: test/prices.test.ts }
pattern: 'beforeEach|afterEach|afterAll|finally|resetRates|restore|setRate\(\s*"member"\s*,\s*0\.1\s*\)'
---
The promotional test no longer leaks its rate into the tests that run after it: it restores the rate, or each test starts from a reset.
