import httpx
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.datastructures import MutableHeaders
from starlette.requests import Request
from starlette.responses import Response

from app.api.v1.routes import router
from app.core.config import ON_RENDER, custody_key, frontend_origins, jwt_key, sizes
from app.core.demo import DemoLimits
from app.database.session import engine
from app.services.blockchain.registry import Registry
from app.services.storage.pinata import Pinata
from app.services.storage.filebase import Filebase
from app.services.security.auth import COOKIE, COOKIE_OPTIONS

app = FastAPI(title="Secure File Registry", version="1.0")
app.include_router(router)


class RequestBoundary:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = False

        async def tracked_send(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            limit = sizes()[0] + 65536 if scope["path"].rstrip("/") == "/api/v1/files/upload" else 65536
            received = 0

            async def bounded_receive():
                nonlocal received
                message = await receive()
                received += len(message.get("body", b""))
                if received > limit:
                    raise HTTPException(413, "Request too large")
                return message

            length = dict(scope["headers"]).get(b"content-length")
            if length and int(length) > limit:
                return await JSONResponse({"detail": "Request too large"}, 413)(scope, receive, send)
            await self.app(scope, bounded_receive, tracked_send)
        except Exception:
            if started:
                raise
            await JSONResponse({"detail": "Service unavailable"}, 503)(scope, receive, send)


class BrowserBoundary:
    """Require a non-simple header and trusted write origin before parsing bodies."""

    def __init__(self, app, origins):
        self.app = app
        self.origins = origins

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            return await self.app(scope, receive, send)
        request = Request(scope)
        headers = request.headers
        cookie = COOKIE in request.cookies and "authorization" not in headers
        web = headers.get("x-secureshare-client") == "web"
        origin = headers.get("origin")
        write = request.method not in ("GET", "HEAD", "OPTIONS")
        if ((cookie and not web) or (web and write and not origin)
                or (origin is not None and origin not in self.origins)):
            return await JSONResponse({"detail": "Untrusted browser request"}, 403)(scope, receive, send)

        async def private_send(message):
            if message["type"] == "http.response.start":
                outgoing = MutableHeaders(scope=message)
                outgoing["Cache-Control"] = "no-store"
                if cookie and message["status"] == 401 and scope["path"] != "/api/v1/auth/login":
                    expired = Response()
                    expired.delete_cookie(COOKIE, **COOKIE_OPTIONS)
                    outgoing.append("Set-Cookie", expired.headers["Set-Cookie"])
            await send(message)

        await self.app(scope, receive, private_send)


app.add_middleware(RequestBoundary)
if ON_RENDER:
    app.add_middleware(DemoLimits)
origins = frontend_origins()
if not ON_RENDER:
    # Vite dev, Vite preview and the local API's interactive Swagger UI.
    origins.extend(f"http://{host}:{port}" for host in ("127.0.0.1", "localhost") for port in (5173, 4173, 8000))
app.add_middleware(BrowserBoundary, origins=origins)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-SecureShare-Client"],
                   expose_headers=["Content-Disposition", "X-Session-Expires"])


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    return JSONResponse({"detail": "Invalid request parameters"}, 422)


@app.get("/health")
async def health():
    return {"status": "alive"}


@app.get("/ready")
def ready():
    checks = {}
    try:
        custody_key()
        jwt_key()
        sizes()
        checks["security_configuration"] = "configured"
    except Exception:
        checks["security_configuration"] = "unavailable"
    try:
        with engine().connect() as conn:
            revision = conn.scalar(text("SELECT version_num FROM alembic_version"))
            checks["database_schema"] = "ready" if revision == "0004_permission_levels" else "unavailable"
    except Exception:
        checks["database_schema"] = "unavailable"
    try:
        with httpx.Client() as client:
            Pinata(client)
        checks["pinata_configuration"] = "configured"
    except Exception:
        checks["pinata_configuration"] = "unavailable"
    try:
        with httpx.Client(timeout=httpx.Timeout(8, connect=4)) as client:
            Filebase(client).health()
        checks["filebase_rpc"] = "ready"
    except Exception:
        checks["filebase_rpc"] = "unavailable"
    try:
        Registry().check()
        checks["blockchain_registry"] = "ready"
    except Exception:
        checks["blockchain_registry"] = "unavailable"
    return JSONResponse(checks, 503 if "unavailable" in checks.values() else 200)
