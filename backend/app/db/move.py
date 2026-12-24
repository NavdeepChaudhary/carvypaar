"""Move all data to a new PostgreSQL database (Render's free one is deleted after 30 days).

Set SUPABASE_DATABASE_URL on the server and deploy. On start, deploy/render/api-start.sh runs

    python -m app.db.move      # DATABASE_URL -> SUPABASE_DATABASE_URL

* The copy is one transaction: either every row arrives, or none and the start fails, which
  leaves the previous version of the site running on the old database.
* Once the new database holds members it is left alone, and the old one isn't contacted again,
  so later starts work after the old database is gone.
* If the old database is already gone or suspended there is nothing to copy from. Setting
  SUPABASE_START_EMPTY=true then starts the site with empty tables instead of stopping.
* Never prints a connection string: they contain passwords.
"""
from __future__ import annotations

import os
import subprocess
import sys
from urllib.parse import urlsplit

from sqlalchemy import Engine, create_engine, func, insert, inspect, select, text

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core.config import Settings
from app.db.base import Base

BATCH = 500


class MoveError(Exception):
    """Something the owner has to fix; the message says what."""


def check_supabase_url(url: str) -> None:
    """Catch the usual copy-and-paste mistakes with a clear message."""
    if "YOUR-PASSWORD" in url.upper():
        raise MoveError("Replace [YOUR-PASSWORD] in SUPABASE_DATABASE_URL with the database password.")
    try:
        parts = urlsplit(url)
        host, port = parts.hostname or "", parts.port or 5432
    except ValueError:
        raise MoveError("SUPABASE_DATABASE_URL isn't a valid address. If the password has symbols such as "
                        "@ : / # [ ], reset it to one with only letters and numbers.") from None
    if not parts.scheme.startswith("postgres") or not host:
        raise MoveError("SUPABASE_DATABASE_URL must start with postgresql://")
    if host.startswith("db.") and host.endswith(".supabase.co"):
        raise MoveError("That is Supabase's direct connection, which Render can't reach. Copy the Session pooler one.")
    if port == 6543:
        raise MoveError("That is the Transaction pooler (port 6543). Copy the Session pooler one (port 5432).")


def protect_tables(target: Engine) -> int:
    """Supabase also offers public tables through its own web API. Row-level security with no
    policies shuts that door; this app connects as the tables' owner, so it isn't affected."""
    with target.begin() as db:
        names = db.scalars(text(
            "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity"
        )).all()
        for name in names:
            db.execute(text(f"ALTER TABLE public.{db.dialect.identifier_preparer.quote(name)} ENABLE ROW LEVEL SECURITY"))
    return len(names)


def has_members(engine: Engine) -> bool:
    if not inspect(engine).has_table("users"):
        return False
    with engine.connect() as db:
        return bool(db.scalar(select(func.count()).select_from(Base.metadata.tables["users"])))


def copy_all(source: Engine, target: Engine) -> dict[str, int]:
    """Copy every table (parents first), restart the id counters, and check the row counts."""
    copied: dict[str, int] = {}
    snapshot = source.connect().execution_options(isolation_level="REPEATABLE READ")
    with snapshot as old, target.begin() as new:
        version = text("SELECT version_num FROM alembic_version")
        if old.scalar(version) != new.scalar(version):
            raise MoveError("The two databases have different versions of the tables. Deploy again, then retry.")
        for table in Base.metadata.sorted_tables:
            order = list(table.primary_key.columns)
            total = 0
            for rows in old.execute(select(table).order_by(*order)).mappings().partitions(BATCH):
                new.execute(insert(table), [dict(r) for r in rows])
                total += len(rows)
            if new.scalar(select(func.count()).select_from(table)) != total:
                raise MoveError(f"Row count mismatch in {table.name}")
            copied[table.name] = total
            for column in order:
                sequence = new.scalar(text("SELECT pg_get_serial_sequence(:t, :c)"), {"t": table.name, "c": column.name})
                if sequence and total:
                    new.execute(text("SELECT setval(CAST(:s AS regclass), :v)"),
                                {"s": sequence, "v": new.scalar(select(func.max(column)))})
    return copied


def move(old_url: str, new_url: str, start_empty: bool = False) -> None:
    check_supabase_url(new_url)
    new_url = Settings._psycopg_driver(new_url)
    target = create_engine(new_url, pool_pre_ping=True)
    # Create or update the tables in the new database.
    result = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"],  # noqa: S603
                            env={**os.environ, "DATABASE_URL": new_url}, capture_output=True, text=True, check=False)
    if result.returncode:
        errors = result.stderr.lower()
        if "password authentication failed" in errors:
            raise MoveError("The new database rejected the password in SUPABASE_DATABASE_URL.")
        if "tenant or user not found" in errors or "could not translate host" in errors or "resolve host" in errors:
            raise MoveError("The address in SUPABASE_DATABASE_URL wasn't found. Copy the Session pooler one again.")
        raise MoveError("Couldn't connect to the new database or create its tables. Check SUPABASE_DATABASE_URL.")
    if has_members(target):
        print("Using the new database (data already moved).")
    elif start_empty:
        print("Starting with an empty database (SUPABASE_START_EMPTY is set). Nothing was copied.")
    else:
        print("Copying all data to the new database...")
        copied = copy_all(create_engine(Settings._psycopg_driver(old_url)), target)
        print(f"Moved {sum(copied.values())} rows in {len(copied)} tables: "
              + ", ".join(f"{name} {n}" for name, n in copied.items() if n))
    protect_tables(target)


def main() -> int:
    old, new = os.environ.get("DATABASE_URL", ""), os.environ.get("SUPABASE_DATABASE_URL", "").strip()
    if not new:
        print("SUPABASE_DATABASE_URL isn't set", file=sys.stderr)
        return 1
    try:
        move(old, new, os.environ.get("SUPABASE_START_EMPTY", "").strip().lower() in ("1", "true", "yes"))
    except MoveError as exc:
        print(f"DATABASE MOVE STOPPED: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:  # noqa: BLE001 - driver errors can quote the address, so show only the kind
        print(f"DATABASE MOVE FAILED: {type(exc).__name__}. Nothing was changed on the old database.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
