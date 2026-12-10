from app.core.config import ConfigurationError, required
from app.services.storage.transport import StorageError, checked_cid, json_record, read_bytes, request


class Filebase:
    def __init__(self, client):
        self.client = client
        origin = required("FILEBASE_RPC_URL").rstrip("/")
        if origin != "https://rpc.filebase.io":
            raise ConfigurationError("Expected official Filebase RPC origin")
        self.bucket = required("FILEBASE_BUCKET")
        self.url = origin + "/api/v0/"
        self.headers = {"Authorization": "Bearer " + required("FILEBASE_API_TOKEN")}

    def rpc(self, path, *, retry=False, **kwargs):
        def call():
            return json_record(self.client.post(self.url + path, headers=self.headers, **kwargs))
        return request(call, retry=retry)

    def health(self):
        self.rpc("version", retry=True)

    def upload(self, ciphertext, file_id, position):
        data = self.rpc("add", params={"cid-version": "1", "wrap-with-directory": "false"},
                        files={"file": (f"{file_id}-{position}.bin", ciphertext, "application/octet-stream")})
        cid = checked_cid(data.get("Hash"))
        return cid, cid

    def confirm(self, cid, object_id):
        if object_id != checked_cid(cid):
            raise StorageError("OBJECT_MISMATCH")
        def lookup():
            response = self.client.post(self.url + "pin/ls", params={"arg": cid}, headers=self.headers)
            # Filebase returns HTTP 400 for a valid CID that is no longer pinned.
            if response.status_code == 400 and "not pinned" in response.json().get("Message", "").lower():
                raise StorageError("PIN_MISSING")
            return json_record(response)
        pins = request(lookup, retry=True)
        keys = pins.get("Keys")
        if not isinstance(keys, dict):
            raise StorageError("INVALID_RESPONSE")
        if cid not in keys:
            raise StorageError("PIN_MISSING")
        pin_type = keys[cid].get("Type") if isinstance(keys[cid], dict) else None
        if pin_type != "recursive" and not (pin_type == "direct" and cid.startswith("bafkrei")):
            raise StorageError("INSUFFICIENT_PIN")

    def read(self, cid, size):
        return read_bytes(self.client, "POST", self.url + "cat", size, headers=self.headers,
                          params={"arg": checked_cid(cid)})

    def remove(self, cid, object_id):
        if checked_cid(cid) != object_id:
            raise StorageError("OBJECT_MISMATCH")
        try:
            self.confirm(cid, object_id)
        except StorageError as exc:
            if exc.code == "PIN_MISSING":
                return
            if exc.code != "INSUFFICIENT_PIN":
                raise
        # CID-scoped unpinning must not remove an additional named bucket object.
        entries = self.rpc("files/ls", params={"arg": "/"}, retry=True).get("Entries") or []
        if sum(entry.get("Hash") == cid for entry in entries) > 1:
            raise StorageError("SHARED_BUCKET_OBJECT")
        result = self.rpc("pin/rm", params={"arg": cid})
        if cid not in result.get("Pins", []):
            raise StorageError("UNCONFIRMED_REMOVAL")
