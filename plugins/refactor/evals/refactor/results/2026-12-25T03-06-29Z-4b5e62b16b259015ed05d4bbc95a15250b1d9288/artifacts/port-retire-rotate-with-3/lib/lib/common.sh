# Shared by the shell tools under bin/.
DEFAULT_KEEP=7

warn() { echo "$(basename "$0"): $*" >&2; }

# An archive with a .hold file beside it is under a retention hold.
held() { [ -e "$1.hold" ]; }
