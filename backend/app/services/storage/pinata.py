import os
from urllib.parse import quote

from app.core.config import gateway_url, required
from app.services.storage.transport import StorageError, checked_cid, read_bytes, request

UPLOAD_URL = "https://uploads.pinata.cloud/v3/files"
FILES_URL = "https://api.pinata.cloud/v3/files/public"


class Pinata:
    def __init__(self, client):
        self.client = client
        self.headers = {"Authorization": "Bearer " + required("PINATA_JWT")}
        self.gateway = gateway_url()
        self.gateway_token = os.getenv("PINATA_GATEWAY_TOKEN")

    def upload(self, ciphertext, file_id, position):
        name = f"{file_id}-{position}.bin"
        def send():
            response = self.client.post(UPLOAD_URL, headers=self.headers,
                                        files={"file": (name, ciphertext, "application/octet-stream")},
                                        data={"network": "public", "cid_version": "v1", "name": name})
            data = response.raise_for_status().json()["data"]
            if not isinstance(data["id"], str) or not data["id"]:
                raise StorageError("INVALID_RESPONSE")
            return checked_cid(data["cid"]), data["id"]
        return request(send)

    def health(self):
        request(lambda: self.client.get(FILES_URL, params={"limit": 1}, headers=self.headers).raise_for_status(), retry=True)

    def confirm(self, cid, object_id):
        url = FILES_URL + "/" + quote(object_id, safe="")
        info = request(lambda: self.client.get(url, headers=self.headers).raise_for_status().json()["data"], retry=True)
        if info.get("id") != object_id or info.get("cid") != checked_cid(cid):
            raise StorageError("OBJECT_MISMATCH")

    def remove(self, cid, object_id):
        try:
            self.confirm(cid, object_id)
            url = FILES_URL + "/" + quote(object_id, safe="")
            request(lambda: self.client.delete(url, headers=self.headers).raise_for_status())
        except StorageError as exc:
            if exc.code != "HTTP_404":
                raise

    def read(self, cid, size):
        headers = {"x-pinata-gateway-token": self.gateway_token} if self.gateway_token else {}
        return read_bytes(self.client, "GET", f"{self.gateway}/ipfs/{checked_cid(cid)}", size, headers=headers)
