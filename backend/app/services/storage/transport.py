"""Bounded IPFS transport and safe, persistable provider error codes."""
import re
from time import sleep

import httpx

CID = re.compile(r"(?:b[a-z2-7]{20,120}|Qm[1-9A-HJ-NP-Za-km-z]{44})")


class StorageError(RuntimeError):
    def __init__(self, code="UNAVAILABLE"):
        self.code = code
        super().__init__(code)


def request(operation, *, retry=False):
    for attempt in range(2 if retry else 1):
        try:
            return operation()
        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code
            code = f"HTTP_{status}"
            transient = status in (408, 429) or status >= 500
        except httpx.RequestError:
            code, transient = "NETWORK", True
        except (ValueError, KeyError, TypeError, AttributeError):
            raise StorageError("INVALID_RESPONSE") from None
        if not retry or attempt or not transient:
            raise StorageError(code) from None
        sleep(0.25)


def json_record(response):
    data = response.raise_for_status().json()
    if not isinstance(data, dict):
        raise StorageError("INVALID_RESPONSE")
    return data


def read_bytes(client, method, url, size, **kwargs):
    def fetch():
        with client.stream(method, url, **kwargs) as response:
            response.raise_for_status()
            content = bytearray()
            for block in response.iter_bytes(65536):
                if len(content) + len(block) > size:
                    raise StorageError("INVALID_SIZE")
                content.extend(block)
            if len(content) != size:
                raise StorageError("INVALID_SIZE")
            return bytes(content)
    return request(fetch, retry=True)


def checked_cid(value):
    if not isinstance(value, str) or not CID.fullmatch(value):
        raise StorageError("INVALID_CID")
    return value
