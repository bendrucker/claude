import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class SummaryTest(unittest.TestCase):
    def test_sample(self):
        out = subprocess.run(
            [sys.executable, str(ROOT / "legacy/summary.py"), str(ROOT / "test/fixtures")],
            capture_output=True, text=True, check=True,
        ).stdout
        self.assertEqual(out, (ROOT / "test/fixtures/sample.txt").read_text())


if __name__ == "__main__":
    unittest.main()
