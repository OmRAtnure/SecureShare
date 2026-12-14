"""Bound resource use on a single small public demo instance."""
from collections import defaultdict, deque
import os
from time import monotonic

from fastapi.responses import JSONResponse

# Per process, across all clients. No dependence on untrusted forwarded IP headers.
WINDOWS = {
    "register": (4, 3600), "login": (12, 60), "upload": (6, 3600),
    "preview": (30, 60), "download": (12, 60), "verify": (12, 60),
    "ready": (6, 60), "other": (180, 60),
}


def operation(path):
    if path == "/ready":
        return "ready"
    if path in ("/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/files/upload"):
        return path.rsplit("/", 1)[1]
    if path.startswith("/api/v1/files/"):
        parts = path.split("/")
        if len(parts) >= 6 and parts[5] in ("download", "verify", "preview"):
            return parts[5]
    return "other"


class DemoLimits:
    """ASGI admission before multipart parsing, held through the final response body."""

    def __init__(self, app):
        self.app = app
        self.times = defaultdict(deque)
        self.active = 0
        self.busy = False

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] == "/health":
            return await self.app(scope, receive, send)
        name = operation(scope["path"].rstrip("/"))
        if ((name == "register" and os.getenv("REGISTRATION_ENABLED") != "true")
                or (name == "upload" and os.getenv("UPLOADS_ENABLED") != "true")):
            return await JSONResponse({"detail": "Operation disabled"}, 403)(scope, receive, send)

        costly = name not in ("ready", "other")
        now = monotonic()
        count, seconds = WINDOWS[name]
        recent = self.times[name]
        while recent and recent[0] <= now - seconds:
            recent.popleft()
        if len(recent) >= count or self.active >= 8 or (costly and self.busy):
            retry = int(recent[0] + seconds - now) + 1 if len(recent) >= count else 5
            return await JSONResponse({"detail": "Demo request limit reached"}, 429,
                                      headers={"Retry-After": str(retry)})(scope, receive, send)

        # One Uvicorn event loop. No await between testing and reserving capacity.
        recent.append(now)
        self.active += 1
        if costly:
            self.busy = True
        try:
            await self.app(scope, receive, send)
        finally:
            if costly:
                self.busy = False
            self.active -= 1
