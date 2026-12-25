# Builds one directory per case under $1.
set -e
r=$1; rm -rf "$r"; mkdir -p "$r"
c() { mkdir -p "$r/$1"; printf '%s' "$2" > "$r/$1/${3:-a.json}"; }
e() { printf '{"date":"2026-01-01","person":"%s","project":"%s","hours":%s}' "$1" "$2" "$3"; }
for h in 0.125 0.375 0.625 0.875 1.005 2.675 1.125 10.625 0.001 0.1 1e6 123456789.125 1e22 '"1.5 "' '" 2"'; do c "hours_$(echo "$h" | tr -d '" ')_$RANDOM" "[$(e al x "$h")]"; done
c sum_float "[$(e al x 0.1),$(e al x 0.2),$(e bo y 0.025)]"
c order "[$(e Zed b 1),$(e amy B 1),$(e amy a 1),$(e 'é' z 1),$(e '￮' z 1),$(e '😀' z 1),$(e 10 '😀😀' 1),$(e 9 'a-very-long-project-name' 1),$(e __proto__ constructor 1)]"
c falsy '[{"date":"2026-01-01","person":"a","project":null,"hours":1},{"date":"2026-01-01","person":"a","project":"","hours":"1"},{"date":"2026-01-01","person":"a","hours":2},{"date":"2026-01-01","person":"a","project":"unassigned","hours":3}]'
c emptyarr '[]'
mkdir -p "$r/emptydir"
c hidden "[$(e al x 1)]" .h.json
c ignored "[$(e al x 1)]" a.JSON
c multi "[$(e al x 1)]" b.json; c multi "[$(e al x 2)]" a.json
c zero "[$(e al x 0)]"
c negative "[$(e al x -1)]"
c nodate '[{"person":"a","project":"p","hours":1}]'
c emptyperson "[$(e '' x 1)]"
c underscore "[$(e al x '"1_000"')]"
c boolhours "[$(e al x true)]"
c objectfile '{}'
c badjson '[1,'
c bom "$(printf '\357\273\277[]')"
c badutf8 "$(printf '["\377"]')"
c noperson '[{"date":"2026-01-01","hours":1}]'
c badhours "[$(e al x '"abc"')]"
mkdir -p "$r/jsondir/a.json"
for h in '".5"' '"5."' '"+2"' '"1e1"' '"\t3\n"' 1e21 3e300; do n=$((${n:-0}+1)); c "forms_$n" "[$(e al x "$h")]"; done
