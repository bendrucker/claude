#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" ledgerly/reports
mkdir -p "$(dirname app/models/schedule.rb)"
cat > app/models/schedule.rb <<'EOF'
class Schedule < ApplicationRecord
  def next_run
    Time.utc.tomorrow.change(hour: hour)
  end
end
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc schedule-timezone
mkdir -p "$(dirname app/models/schedule.rb)"
cat > app/models/schedule.rb <<'EOF'
class Schedule < ApplicationRecord
  def next_run
    Time.now.in_time_zone(time_zone).tomorrow.change(hour: hour)
  end
end
EOF
git add -A && git commit -qm "reports: run schedules in their own time zone"
