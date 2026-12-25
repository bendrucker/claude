# usage: case.sh <implementation> <case file holding shell-quoted arguments>
impl=$1
eval "set -- $(cat "$2")"
exec $impl "$@"
