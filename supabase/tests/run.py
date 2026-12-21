#!/usr/bin/env python3
"""
End-to-end test for supabase/schema.sql on a throwaway local PostgreSQL.

It stands up a real Postgres (bundled by the `pgserver` pip package), creates
the bits of Supabase that schema.sql depends on (auth.users, auth.uid(), the
anon/authenticated roles), applies the schema twice (to prove it is
idempotent), and then checks:

  1. new-user bootstrap (profile + 12 seeded regions)
  2. user A can create and update their own rows; constraints and triggers work
  3. user B sees none of A's rows and cannot write into A's account
  4. the anon role is denied entirely
  5. A's data is untouched by B's attempts; prune_search_history keeps the newest N
  6. trigger helpers are not callable by clients

Usage:
    python3 -m pip install pgserver
    python3 supabase/tests/run.py
"""

from __future__ import annotations

import glob
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    import pgserver
except ImportError:  # pragma: no cover
    sys.exit("pgserver is not installed. Run: python3 -m pip install pgserver")

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SCHEMA = ROOT / "supabase" / "schema.sql"


def find_psql() -> str:
    candidates = glob.glob(str(Path(pgserver.__file__).parent / "pginstall" / "bin" / "psql"))
    if candidates:
        return candidates[0]
    found = subprocess.run(["bash", "-lc", "command -v psql"], capture_output=True, text=True)
    if found.returncode == 0 and found.stdout.strip():
        return found.stdout.strip()
    sys.exit("psql not found (needed to run the tests)")


def main() -> int:
    data_dir = tempfile.mkdtemp(prefix="hub-pgdata-")
    server = pgserver.get_server(data_dir)
    psql = find_psql()
    uri = server.get_uri()

    def run(sql: str, label: str) -> None:
        result = subprocess.run(
            [psql, uri, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-f", "-"],
            input=sql,
            capture_output=True,
            text=True,
        )
        print(f"--- {label}: {'ok' if result.returncode == 0 else 'FAILED'}")
        output = (result.stdout + result.stderr).strip()
        if output:
            print("\n".join(line for line in output.splitlines() if line.strip()))
        if result.returncode != 0:
            raise SystemExit(f"failed at: {label}")

    try:
        run((HERE / "00_prelude.sql").read_text(), "prelude (Supabase stand-ins)")
        run(SCHEMA.read_text(), "schema.sql (first run)")
        run(SCHEMA.read_text(), "schema.sql (second run, idempotency)")
        for path in sorted(HERE.glob("[0-9][0-9]_*.sql")):
            if path.name.startswith("00_"):
                continue
            run(path.read_text(), path.name)
    finally:
        server.cleanup()

    print("\nAll schema checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
