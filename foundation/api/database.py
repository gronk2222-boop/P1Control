import hashlib
import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row


def connect():
    return psycopg.connect(os.environ["P1_DATABASE_URL"], row_factory=dict_row, connect_timeout=5)


def migrate():
    with connect() as db:
        db.execute("SELECT pg_advisory_xact_lock(137010, 1)")
        db.execute("""
            CREATE TABLE IF NOT EXISTS p1_schema_migration (
                filename text PRIMARY KEY, checksum text NOT NULL
            )
        """)
        for path in sorted(Path(__file__).with_name("migrations").glob("*.sql")):
            contents = path.read_bytes()
            checksum = hashlib.sha256(contents).hexdigest()
            applied = db.execute(
                "SELECT checksum FROM p1_schema_migration WHERE filename = %s", (path.name,)
            ).fetchone()
            if applied:
                if applied["checksum"] != checksum:
                    raise RuntimeError(f"Applied migration changed: {path.name}")
                continue
            db.execute(contents.decode())
            db.execute("INSERT INTO p1_schema_migration VALUES (%s, %s)", (path.name, checksum))


if __name__ == "__main__":
    migrate()
