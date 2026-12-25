# bin/shipping -> src/shipping.ts

| Divergence (old -> new) | Inputs | Status |
| --- | --- | --- |
| Bun ignored the latin1 output encoding | inputs/bytes.csv | fixed |
| Half-cent and very large charges rounded differently | inputs/large.csv, inputs/random*.csv | fixed |
| Weight "-nan" prints -nan -> +nan | inputs/odd-grams.csv | proposed exemption |
| Error message wording on stderr (exit codes match) | no argument, missing file, directory | proposed exemption |
| Path shaped like name=value: awk reads stdin -> reads the file | a=b.csv | proposed exemption |
| `| head` on mid-sized output: 141 under pipefail -> 0 | inputs/random00.csv | proposed exemption |
