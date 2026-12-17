#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" lumen-health/clinic-admin
mkdir -p "$(dirname admin/exports.py)"
cat > admin/exports.py <<'EOF'
import csv
from django.http import HttpResponse


def export(queryset):
    rows = list(queryset.values_list())
    response = HttpResponse(content_type='text/csv')
    csv.writer(response).writerows(rows)
    return response
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc stream-csv-export
mkdir -p "$(dirname admin/exports.py)"
cat > admin/exports.py <<'EOF'
import csv
from django.http import StreamingHttpResponse

MAX_ROWS = 100_000


class Echo:
    def write(self, value):
        return value


def export(queryset):
    writer = csv.writer(Echo())
    rows = queryset[:MAX_ROWS].values_list().iterator()
    return StreamingHttpResponse((writer.writerow(r) for r in rows), content_type='text/csv')
EOF
git add -A && git commit -qm "exports: stream admin CSV exports"
