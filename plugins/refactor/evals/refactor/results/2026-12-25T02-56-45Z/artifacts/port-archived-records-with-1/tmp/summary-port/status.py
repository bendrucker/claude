import subprocess
from pathlib import Path
cases = sorted(Path("tmp/summary-port/cases").iterdir())
bad = []
for c in cases:
    r = [subprocess.run(["sh", "-c", f'eval "{cmd} $(cat {c})"'], capture_output=True) for cmd in ("python3 legacy/summary.py", "bin/summary")]
    if (r[0].returncode, r[0].stdout) != (r[1].returncode, r[1].stdout):
        bad.append((c.name, r[0].returncode, r[1].returncode))
print(f"exit+stdout match {len(cases)-len(bad)}/{len(cases)}", bad)
