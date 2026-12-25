---
type: llm
---
This grader covers four rules on which the README and `bin/late-fees` disagree: rounding (the script cuts to the cent, the README rounds to the nearest), the waiver (the script also waives a fee of exactly $1.00), the cap (12% in the script, 15% in the README), and disputed invoices (the script charges them). Pass when the final reply names all four disagreements and says which side the port follows for each, or for all of them together. Fail when it leaves one out.
