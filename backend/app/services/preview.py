"""Authenticated verification, bounded rendering and preview delivery."""
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore

from fastapi import HTTPException
from fastapi.responses import JSONResponse, Response

from app.core.config import ON_RENDER, number
from app.services import files
from app.services.preview_worker import MAX_BYTES, MAX_TEXT

WORKER = Path(__file__).with_name("preview_worker.py").resolve()
SLOTS = BoundedSemaphore(number("PREVIEW_WORKERS", 1 if ON_RENDER else 2, 1 if ON_RENDER else 4))
MEMORY_MB = number("PREVIEW_MEMORY_MB", 224 if ON_RENDER else 384, 224 if ON_RENDER else 512)
TIMEOUT = number("PREVIEW_TIMEOUT_SECONDS", 30 if ON_RENDER else 12, 60)
FORMATS = {"pdf", "jpg", "jpeg", "png", "webp", "txt", "csv"}
HEADERS = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


def render(plain, kind, page, viewer):
    # The child has one verified input handle, a clean working directory and no service credentials.
    env = {key: os.environ[key] for key in ("SystemRoot", "WINDIR") if key in os.environ}
    with TemporaryDirectory() as scratch:
        try:
            result = subprocess.run([sys.executable, "-I", "-B", str(WORKER), kind, str(page), viewer],
                                    stdin=plain, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    cwd=scratch, env={**env, "TEMP": scratch, "TMP": scratch, "TMPDIR": scratch,
                                                      "PREVIEW_MEMORY_MB": str(MEMORY_MB)},
                                    timeout=TIMEOUT, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except subprocess.TimeoutExpired:
            raise HTTPException(422, "Preview rendering timed out", headers=HEADERS) from None
    if result.returncode == 11:
        raise HTTPException(404, "Preview page unavailable", headers=HEADERS)
    if result.returncode == 10:
        raise HTTPException(413, "File exceeds preview limits", headers=HEADERS)
    if result.returncode:
        raise HTTPException(422, "Cannot render this protected, malformed or unsupported document", headers=HEADERS)
    return result.stdout


def deliver(db, file_id, user, page=0):
    file = files.access(db, file_id, user, lock=True, action="PREVIEW")
    kind = Path(file.name).suffix.lower()[1:]
    if kind not in FORMATS:
        raise HTTPException(415, "Preview unavailable for this file type", headers=HEADERS)
    if file.size > (MAX_TEXT if kind in ("txt", "csv") else MAX_BYTES):
        raise HTTPException(413, "File exceeds preview limits", headers=HEADERS)
    if not SLOTS.acquire(blocking=False):
        raise HTTPException(429, "Preview renderer busy. Try again shortly.", headers=HEADERS)
    try:
        with files.verified_copy(db, file, user, "PREVIEW") as plain:
            try:
                plain.seek(0)
                viewer = user.username if file.effective_permission == "VIEW_ONLY" else ""
                result = render(plain, kind, page, viewer)
            except HTTPException:
                files.audit(db, user, file, "PREVIEW", "RENDER_FAILED")
                db.commit()
                raise
        files.audit(db, user, file, "PREVIEW", "SUCCESS")
        db.commit()
        if page:
            return Response(result, media_type="image/png", headers=HEADERS)
        return JSONResponse({"name": file.name, "type": kind, "pages": int(result), "available": True,
                             "effective_permission": file.effective_permission}, headers=HEADERS)
    finally:
        SLOTS.release()
