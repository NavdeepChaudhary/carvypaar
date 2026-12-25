import socket

from app.db.reachable import host_exists


def test_existing_host_or_no_host_counts_as_reachable():
    assert host_exists("postgresql://u:p@localhost:5432/x")
    assert host_exists("")


def test_missing_host_is_unreachable_after_retries(monkeypatch):
    calls = []

    def lookup(*args):
        calls.append(args)
        raise socket.gaierror(-2, "Name or service not known")

    monkeypatch.setattr(socket, "getaddrinfo", lookup)
    assert not host_exists("postgresql://u:p@dpg-gone/x", attempts=3, wait=0)
    assert len(calls) == 3


def test_one_failed_lookup_is_retried(monkeypatch):
    answers = [socket.gaierror(-3, "Temporary failure"), []]

    def lookup(*args):
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(socket, "getaddrinfo", lookup)
    assert host_exists("postgresql://u:p@db/x", wait=0)
