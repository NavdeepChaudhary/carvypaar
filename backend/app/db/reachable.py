"""Exit 1 only if the DATABASE_URL host doesn't exist any more (an expired Render database).

A database that exists but is slow, busy or refuses the password still counts as reachable: then
the server must fail loudly, not switch to the temporary database (see deploy/render/api-start.sh).
"""
from __future__ import annotations

import os
import socket
import sys
import time
from urllib.parse import urlsplit


def host_exists(url: str, attempts: int = 5, wait: float = 3.0) -> bool:
    host = urlsplit(url).hostname
    if not host:
        return True  # nothing to look up; let the normal start report the problem
    for attempt in range(attempts):
        try:
            socket.getaddrinfo(host, None)
            return True
        except socket.gaierror:
            if attempt < attempts - 1:
                time.sleep(wait)
    return False


if __name__ == "__main__":  # pragma: no cover
    sys.exit(0 if host_exists(os.environ.get("DATABASE_URL", "")) else 1)
