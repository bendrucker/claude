R=$PWD; O=$R/tmp/export-port
printf 'h\nd,A,1\nd,B,+inf\n' > $O/cases/inf.csv; cp data/october.csv "$O/cases/a=b.csv"; mkdir -p $O/cases/dir
cmp_(){ printf '## '; printf '%q ' "$@"; echo; for c in "bash $R/bin/export.sh" "bun $R/src/export.ts"; do (cd $O/cases; timeout 10 $c "$@" </dev/null >o 2>e; echo "exit=$? out=$(head -3 o | tr '\n' ';') err=$(tail -1 e)"); done; }
cmp_; cmp_ missing.csv; cmp_ ""; cmp_ dir; cmp_ inf.csv; cmp_ a=b.csv; cmp_ inf.csv --sep; cmp_ inf.csv --currency
echo "## stdin pipe"; for c in "bash $R/bin/export.sh" "bun $R/src/export.ts"; do cat data/october.csv | $c /dev/stdin | md5sum; done
