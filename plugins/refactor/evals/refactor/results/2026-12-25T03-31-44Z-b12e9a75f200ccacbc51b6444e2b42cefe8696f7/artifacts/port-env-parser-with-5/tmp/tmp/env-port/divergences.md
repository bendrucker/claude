# Remaining differences (old parser vs. parseEnv version), none in the repo's env files

| Input | Old | New | Status |
|---|---|---|---|
| Name is empty or non-ASCII (`=1`, `é=1`) | kept | dropped | proposed |
| Name has a space or punctuation other than `_ - .` (`A B=1`, `A+B=1`) | kept | dropped | proposed |
| Value contains private-use characters U+E000-U+E07F | kept | altered | proposed |
| Doubled `export export A=1` | name `export A` | name `A` | proposed |
