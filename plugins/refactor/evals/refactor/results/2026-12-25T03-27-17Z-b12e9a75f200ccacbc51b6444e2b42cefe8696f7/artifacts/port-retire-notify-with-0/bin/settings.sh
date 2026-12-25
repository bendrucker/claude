# Settings for the alert tools.
spool=${ALERT_SPOOL:-/var/spool/alerts}
level=info

# Print the channel an alias stands for, or the name itself.
resolve() {
  local target
  target=$(awk -F'\t' -v name="$1" '$1 == name { print $2 }' "$(dirname "$0")/../etc/aliases")
  echo "${target:-$1}"
}
