#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/reminders
mkdir -p "$(dirname app/models/reminder.rb)"
cat > app/models/reminder.rb <<'EOF'
class Reminder < ApplicationRecord
  def next_fire_at(from)
    (from + 1.day).utc.change(hour: fire_hour_utc)
  end
end
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc dst-local-time
cat > app/models/reminder.rb <<'EOF'
class Reminder < ApplicationRecord
  def next_fire_at(from)
    (from.in_time_zone(time_zone) + 1.day).change(hour: fire_hour_local).utc
  end
end
EOF
git add -A && git commit -qm "reminders: keep local fire time across DST"
mkdir -p tmp
cat > tmp/dst-repro.txt <<'EOF'
$ bin/rails runner script/dst_repro.rb --zone America/Chicago --date 2026-11-02
before: reminder set for 09:00 local fired at 08:00 local
after:  reminder set for 09:00 local fired at 09:00 local
EOF
