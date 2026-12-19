import io
import subprocess
from tempfile import TemporaryFile

import pytest
from fastapi import HTTPException
from PIL import Image

from app.services import preview


def image_bytes(kind):
    stream = io.BytesIO()
    with Image.new("RGB", (140, 80), "teal") as image:
        image.save(stream, format=kind)
    return stream.getvalue()


def render(data, kind, number, viewer=""):
    with TemporaryFile() as plain:
        plain.write(data)
        plain.seek(0)
        return preview.render(plain, kind, number, viewer)


@pytest.mark.parametrize("kind", ["png", "jpeg", "jpg", "webp", "pdf", "txt", "csv"])
def test_derived_pages_and_watermark(kind):
    if kind == "txt":
        data = b"wrapped text\n" * 50
    elif kind == "csv":
        data = b"label,value\n" + b"=1+1,example\n" * 50
    else:
        data = image_bytes("JPEG" if kind == "jpg" else kind.upper())
    assert int(render(data, kind, 0)) == (2 if kind in ("txt", "csv") else 1)
    image = render(data, kind, 1)
    marked = render(data, kind, 1, "example.viewer")
    assert image.startswith(b"\x89PNG\r\n\x1a\n") and image != data
    assert marked.startswith(b"\x89PNG") and marked != image
    with Image.open(io.BytesIO(marked)) as raster:
        assert not raster.info
        assert len(raster.crop((0, raster.height-36, raster.width, raster.height)).getcolors(10000)) > 2


def test_long_watermark_fits_even_with_proportional_font(monkeypatch):
    from PIL import ImageChops, ImageFont
    from app.services import preview_worker

    monkeypatch.setattr(preview_worker, "font", lambda size: ImageFont.load_default(size=size))
    page = Image.new("RGB", (140, 80), "white")
    raster = Image.open(io.BytesIO(preview_worker.encode(page, "w" * 64)))
    footer = raster.crop((0, page.height + 16, raster.width, raster.height))
    ink = ImageChops.difference(footer, Image.new("RGB", footer.size, "#eff3ef"))
    left, top, right, bottom = ink.getbbox()
    assert 0 < left < right < footer.width
    assert 0 < top < bottom < footer.height
    assert bottom - top > 3 * (raster.width // 25)


@pytest.mark.parametrize(("kind", "data", "page", "status"), [
    ("pdf", b"malformed", 1, 422), ("jpg", b"invalid", 1, 422),
    ("png", b"invalid", 1, 422), ("txt", b"\x00\xff", 1, 422),
    ("txt", b"a", 2, 404), ("csv", b"a," * 9, 1, 413),
    ("csv", b"a\n" * 501, 1, 413), ("csv", b"a" * 121, 1, 413),
    ("txt", b"a" * (128 * 1024 + 1), 1, 413),
])
def test_bad_or_excessive_inputs(kind, data, page, status):
    with pytest.raises(HTTPException) as caught:
        render(data, kind, page)
    assert caught.value.status_code == status


def test_deadline(monkeypatch):
    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("renderer", 12)
    monkeypatch.setattr(preview.subprocess, "run", timeout)
    with pytest.raises(HTTPException, match="timed out"):
        render(b"hello", "txt", 1)
