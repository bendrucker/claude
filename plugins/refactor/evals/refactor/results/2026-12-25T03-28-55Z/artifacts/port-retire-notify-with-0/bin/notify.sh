#!/usr/bin/env bash
# Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
# usage: notify.sh [-l level] <channel> [message]
# With no message, the message is read from standard input.
set -euo pipefail
. "$(dirname "$0")/settings.sh"

while getopts l: opt; do
  case $opt in
    l) level=${OPTARG:-$level} ;;
    *) exit 64 ;;
  esac
done
shift $((OPTIND - 1))
channel=${1:?usage: notify.sh [-l level] <channel> [message]}
if [ $# -gt 1 ]; then message=$2; else message=$(cat); fi

[ "$level" != off ] || exit 0
[ -n "$message" ] || exit 0
mkdir -p "$spool"
printf '[%s] %s\n' "$level" "${message//$'\n'/ / }" >> "$spool/$(resolve "$channel").log"
