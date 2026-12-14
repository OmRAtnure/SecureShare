"""One-shot raster worker. No application configuration or database imports."""
import csv
from contextlib import closing
import io
import math
import os
from uuid import uuid4
import sys
import textwrap
from datetime import UTC, datetime

MAX_BYTES = 16 * 1024 * 1024
MAX_TEXT = 128 * 1024
MAX_PAGES = 100
MAX_PIXELS = 16_000_000
EDGE = 1440
WIDTH, HEIGHT = 1120, 1400
LINES = 48


class Limit(ValueError):
    pass


class PageUnavailable(ValueError):
    pass


def restrict_memory():
    cap = int(os.getenv("PREVIEW_MEMORY_MB", "384")) * 1024 * 1024
    if os.name == "nt":
        import win32api
        import win32job
        job = win32job.CreateJobObject(None, "SecureShare-" + uuid4().hex)
        kind = win32job.JobObjectExtendedLimitInformation
        info = win32job.QueryInformationJobObject(job, kind)
        info["BasicLimitInformation"].update(
            LimitFlags=win32job.JOB_OBJECT_LIMIT_PROCESS_MEMORY | win32job.JOB_OBJECT_LIMIT_ACTIVE_PROCESS,
            ActiveProcessLimit=1)
        info["ProcessMemoryLimit"] = cap
        win32job.SetInformationJobObject(job, kind, info)
        win32job.AssignProcessToJobObject(job, win32api.GetCurrentProcess())
        return job
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (cap, cap))


def check_page(number, pages):
    if not 1 <= pages <= MAX_PAGES:
        raise Limit()
    if number and not 1 <= number <= pages:
        raise PageUnavailable()


def font(size):
    from PIL import ImageFont
    try:
        return ImageFont.truetype("cour.ttf" if os.name == "nt" else "DejaVuSansMono.ttf", size)
    except OSError:
        return ImageFont.load_default(size=size)


def pdf_image(data, number):
    import pypdfium2 as pdf
    import pypdfium2.raw as raw
    with pdf.PdfDocument(data) as document:
        if raw.FPDF_GetSecurityHandlerRevision(document) >= 0:
            raise ValueError()
        count = len(document)
        check_page(number, count)
        if not number:
            return count, None
        with closing(document[number - 1]) as page:
            width, height = page.get_size()
            if not all(math.isfinite(n) and 0 < n <= 14400 for n in (width, height)):
                raise Limit()
            bitmap = page.render(scale=min(2, EDGE / max(width, height)), may_draw_forms=False,
                                 draw_annots=False)
            try:
                return count, bitmap.to_pil().convert("RGB")
            finally:
                bitmap.close()


def photo(data, kind, number):
    from PIL import Image, ImageOps
    check_page(number, 1)
    expected = {"jpg": "JPEG", "jpeg": "JPEG", "webp": "WEBP", "png": "PNG"}[kind]
    with Image.open(io.BytesIO(data), formats=[expected]) as source:
        if source.width * source.height > MAX_PIXELS or getattr(source, "n_frames", 1) != 1:
            raise Limit()
        source.load()
        if not number:
            return 1, None
        image = ImageOps.exif_transpose(source).convert("RGBA")
        image.thumbnail((EDGE, EDGE), Image.Resampling.LANCZOS)
        page = Image.new("RGB", image.size, "white")
        page.paste(image, mask=image.getchannel("A"))
        return 1, page


def decode(data):
    if len(data) > MAX_TEXT:
        raise Limit()
    encoding = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    value = data.decode(encoding)
    if any(ord(c) < 32 and c not in "\r\n\t" for c in value):
        raise ValueError()
    return value


def document_image(data, kind, number):
    from PIL import Image, ImageDraw
    value = decode(data)
    if kind == "txt":
        rows = [[line] for line in value.splitlines()]
        columns = 1
    else:
        rows = []
        for row in csv.reader(io.StringIO(value, newline=""), strict=True):
            if len(rows) >= 500 or len(row) > 8 or any(len(cell) > 120 for cell in row):
                raise Limit()
            rows.append(row)
        columns = max([1] + [len(row) for row in rows])
    cell_width = (WIDTH - 64) // columns
    wrap_at = max(1, (cell_width - 16) // 13)
    pages = [[]]
    for row in rows:
        cells = [textwrap.wrap(cell.expandtabs(4), width=wrap_at, replace_whitespace=False,
                               drop_whitespace=False) or [""] for cell in row]
        height = max((len(lines) for lines in cells), default=1)
        if kind == "csv" and len(pages[-1]) + height > LINES:
            pages.append([])
        for index in range(height):
            if len(pages[-1]) == LINES:
                pages.append([])
            if len(pages) > MAX_PAGES:
                raise Limit()
            pages[-1].append(([lines[index] if index < len(lines) else "" for lines in cells], index == 0))
    check_page(number, len(pages))
    if not number:
        return len(pages), None
    page = Image.new("RGB", (WIDTH, HEIGHT), "white")
    draw = ImageDraw.Draw(page)
    face = font(20)
    for i, (cells, first) in enumerate(pages[number - 1]):
        y = 32 + i * 27
        if kind == "csv" and first:
            draw.line((32, y, WIDTH-32, y), fill="#ced9d1")
        for col, cell in enumerate(cells):
            x = 32 + cell_width * col
            if kind == "csv":
                draw.line((x, y, x, y + 27), fill="#ced9d1")
            draw.text((x + 6, y + 2), cell, font=face, fill="#18251c")
    return len(pages), page


def encode(page, viewer):
    from PIL import Image, ImageDraw
    # A fresh canvas drops source metadata and separates original image bytes from previews.
    width = max(page.width + 16, 940 if viewer else 32)
    canvas = Image.new("RGB", (width, page.height + (56 if viewer else 16)), "#eff3ef")
    canvas.paste(page, ((width - page.width) // 2, 8))
    if viewer:
        stamp = "SecureShare | " + viewer + " | " + datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")
        draw = ImageDraw.Draw(canvas, "RGBA")
        face = font(13)
        for y in (page.height // 3, 2 * page.height // 3):
            draw.rectangle((0, y, width, y + 21), fill=(255, 255, 255, 150))
            draw.text((12, y + 3), stamp, font=face, fill=(35, 67, 49, 210))
        draw.text((12, page.height + 19), stamp, font=face, fill="#214d38")
    output = io.BytesIO()
    canvas.save(output, "PNG")
    return output.getvalue()


def main():
    job = restrict_memory()  # Retain the Windows job handle until process exit.
    kind, arg, viewer = sys.argv[1:]
    number = int(arg)
    bound = MAX_TEXT if kind in ("txt", "csv") else MAX_BYTES
    data = sys.stdin.buffer.read(bound + 1)
    if len(data) > bound:
        raise Limit()
    if kind == "pdf":
        pages, page = pdf_image(data, number)
    elif kind in ("txt", "csv"):
        pages, page = document_image(data, kind, number)
    else:
        pages, page = photo(data, kind, number)
    sys.stdout.buffer.write(encode(page, viewer) if number else str(pages).encode("ascii"))
    return job


if __name__ == "__main__":
    try:
        main()
    except (MemoryError, Limit):
        sys.exit(10)
    except PageUnavailable:
        sys.exit(11)
    except Exception:
        sys.exit(12)
