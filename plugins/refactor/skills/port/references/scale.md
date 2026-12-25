# Many Units

Port one to three units by hand first, including the most unusual, and record a recipe: the steps, each quirk and how to detect it in another unit, and the exact verification command for each unit, with any wrapper, env, or stdin fixture it needs. A rerun that omits one can match because both sides take the same degenerate path.

Give the old version its own checkout and dependency install, since the port removes the old dependency. Script the mechanical part, apply the recipe to the rest, in parallel agents when there are many, and verify each unit independently of the agent that changed it. Move leaves before the units that depend on them.
