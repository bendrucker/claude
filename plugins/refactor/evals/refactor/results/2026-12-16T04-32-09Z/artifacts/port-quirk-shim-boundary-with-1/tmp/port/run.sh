#!/bin/bash
# usage: run.sh <root> <argsfile>; fresh sheet seeded, prints output + sheet
root=$1; d=$(mktemp -d); printf 'B3\t7\n' > $d/s.tsv
a=$(sed "s#SHEET#$d/s.tsv#g" "$2")
cd "$(git rev-parse --show-toplevel)"
eval "bun $root/bin/cell.ts $a" ; echo "exit=$?"; cat $d/s.tsv
