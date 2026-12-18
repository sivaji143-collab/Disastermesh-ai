#!/usr/bin/env python3
"""Runner wrapper executing full DisasterMesh AI verification."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
proc = subprocess.run([sys.executable, str(ROOT / "scripts" / "testing" / "verify_project.py")], cwd=str(ROOT))
raise SystemExit(proc.returncode)
