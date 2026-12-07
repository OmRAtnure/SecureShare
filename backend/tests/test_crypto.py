import io
import os
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.crypto import primitives as c
from app.services.security import keys


def test_standard_kem_and_dsa():
    pk, sk = c.kem.generate_keypair()
    capsule, shared = c.kem.encrypt(pk)
    assert c.kem.decrypt(sk, capsule) == shared
    pk, sk = c.dsa.generate_keypair()
    signed = c.dsa.sign(sk, b"manifest")
    c.verify_signature(pk, b"manifest", signed)
    with pytest.raises(c.IntegrityError):
        c.verify_signature(pk, b"changed", signed)


@pytest.mark.parametrize("data", [b"", os.urandom(c.BLOCK + 17)])
def test_stream_gcm_and_tamper(data):
    key, nonce = os.urandom(32), os.urandom(12)
    source = io.BytesIO()
    size, sha = c.encrypt_stream(io.BytesIO(data), source, key, nonce, b"id", len(data))
    assert size == len(data) and c.digest(source.getvalue()) == sha
    destination = io.BytesIO()
    c.decrypt_stream(source, destination, key, nonce, b"id")
    assert destination.read() == data
    for wrong_aad, flip in [(b"changed", False), (b"id", True)]:
        copy = bytearray(source.getvalue())
        if flip:
            copy[-1] ^= 1
        with pytest.raises(c.IntegrityError):
            c.decrypt_stream(io.BytesIO(copy), io.BytesIO(), key, nonce, wrong_aad)
    with pytest.raises(OverflowError):
        c.encrypt_stream(io.BytesIO(b"large"), io.BytesIO(), key, nonce, b"id", 1)


def test_envelope_identity_and_custody(monkeypatch):
    import base64
    monkeypatch.setenv("KEY_PROTECTION_KEY", base64.b64encode(os.urandom(32)).decode())
    user = keys.generate(uuid4())
    other = keys.generate(uuid4())
    file = SimpleNamespace(id=uuid4(), version=1, owner_id=user.user_id)
    dek = os.urandom(32)
    for recipient in [user, other]:
        env = keys.make_envelope(file, recipient, dek)
        assert keys.recover(file, recipient, env) == dek
        env.id = uuid4()
        with pytest.raises(c.IntegrityError):
            keys.recover(file, recipient, env)
    user.sign_private_box = other.sign_private_box
    with pytest.raises(c.IntegrityError):
        keys.signing_key(user)
