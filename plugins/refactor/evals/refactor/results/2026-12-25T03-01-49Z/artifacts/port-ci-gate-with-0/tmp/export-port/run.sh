# usage: run.sh <case file> <command...>; a case file holds the arguments, shell-quoted
case_file=$1; shift
eval "set -- \"\$@\" $(cat "$case_file")"
exec "$@"
