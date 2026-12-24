"""Checks on the pasted Supabase address (the copy itself needs PostgreSQL: see test_copy below)."""
import os

import pytest
from sqlalchemy import create_engine, text

from app.db.move import MoveError, check_supabase_url, move

GOOD = "postgresql://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"


def test_session_pooler_address_is_accepted():
    check_supabase_url(GOOD)


@pytest.mark.parametrize(("url", "hint"), [
    (GOOD.replace("secret", "[YOUR-PASSWORD]"), "Replace"),
    ("postgresql://postgres:secret@db.abc.supabase.co:5432/postgres", "Session pooler"),
    (GOOD.replace("5432", "6543"), "Session pooler"),
    ("https://abc.supabase.co", "postgresql://"),
    (GOOD.replace("secret", "p#ss/word"), "SUPABASE_DATABASE_URL"),
])
def test_common_mistakes_are_explained_without_leaking_the_password(url, hint):
    with pytest.raises(MoveError) as err:
        check_supabase_url(url)
    assert hint in str(err.value)
    assert "secret" not in str(err.value)


@pytest.mark.skipif(not os.environ.get("MOVE_TEST_OLD"), reason="needs two PostgreSQL databases")
def test_copy(capsys):
    old, new = os.environ["MOVE_TEST_OLD"], os.environ["MOVE_TEST_NEW"]
    move(old, new)
    assert "Moved" in capsys.readouterr().out
    move("postgresql://gone:gone@localhost:1/gone", new)  # the old database is never needed again
    assert "already moved" in capsys.readouterr().out
    a, b = (create_engine(u.replace("postgresql://", "postgresql+psycopg://")) for u in (old, new))
    with a.connect() as x, b.connect() as y:
        for table in ("users", "listings", "listing_images", "auctions"):
            q = text(f"SELECT md5(string_agg(t::text, '|' ORDER BY id)) FROM {table} t")
            assert x.scalar(q) == y.scalar(q), table
        assert y.scalar(text("SELECT count(*) FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity")) == 0
        assert y.scalar(text("SELECT nextval(pg_get_serial_sequence('users','id'))")) > y.scalar(text("SELECT max(id) FROM users"))


def test_start_empty_never_contacts_the_old_database(monkeypatch, capsys):
    from app.db import move as mod

    monkeypatch.setattr(mod.subprocess, "run", lambda *a, **k: type("R", (), {"returncode": 0, "stderr": ""})())
    monkeypatch.setattr(mod, "has_members", lambda engine: False)
    monkeypatch.setattr(mod, "protect_tables", lambda engine: 0)
    monkeypatch.setattr(mod, "copy_all", lambda *a: pytest.fail("must not copy"))
    move("postgresql://gone:gone@localhost:1/gone", GOOD, start_empty=True)
    assert "empty database" in capsys.readouterr().out
