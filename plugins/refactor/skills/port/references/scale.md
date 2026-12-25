# Many Units

Use this when the same change repeats across many units, such as fifty scripts moving to a new argument parser.

1. Port one to three units by hand with the full method, including the largest and the most unusual.
2. Record a recipe beside the ledger: the transformation steps, each quirk and how to detect it in another unit, and the exact verification command for each unit, with any wrapper, env, or stdin fixture it needs. A rerun that omits one can match because both sides take the same degenerate path.
3. Give the oracle its own checkout and dependency install, since the port removes the old dependency.
4. Run a codemod for the mechanical part. Past about five units, apply the recipe to the rest with a workflow or one `Agent` per batch. Without either, work through them inline.
5. Verify each unit independently of the agent that changed it. When failures cluster around one cause, update the recipe and rerun those units.

Move leaves before the units that depend on them.
