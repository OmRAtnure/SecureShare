import hmac
from uuid import uuid4

from app.core.config import custody_key
from app.crypto import primitives as c
from app.models.tables import Envelope, Keys


def private_context(keys, purpose):
    return c.context("private", keys.user_id, keys.id, purpose)


def generate(user_id):
    keys = Keys(id=uuid4(), user_id=user_id, suite=c.SUITE)
    keys.kem_public, kem_private = c.kem.generate_keypair()
    keys.sign_public, sign_private = c.dsa.generate_keypair()
    root = custody_key()
    keys.kem_private_box = c.seal(root, kem_private, private_context(keys, "kem"))
    keys.sign_private_box = c.seal(root, sign_private, private_context(keys, "sign"))
    return keys


def signing_key(keys):
    return c.unseal(custody_key(), keys.sign_private_box, private_context(keys, "sign"))


def envelope_context(file, keys, envelope_id):
    return c.context("envelope", file.id, file.version, file.owner_id, keys.user_id, keys.id, envelope_id)


def make_envelope(file, keys, dek):
    env = Envelope(id=uuid4(), file_id=file.id, key_id=keys.id, recipient_id=keys.user_id, suite=c.SUITE)
    env.capsule, env.wrapped = c.wrap_key(keys.kem_public, dek, envelope_context(file, keys, env.id))
    return env


def recover(file, keys, env):
    if (env is None or env.suite != c.SUITE or env.key_id != keys.id
            or env.recipient_id != keys.user_id or env.file_id != file.id):
        raise c.IntegrityError("Envelope identity mismatch")
    private = c.unseal(custody_key(), keys.kem_private_box, private_context(keys, "kem"))
    return c.unwrap_key(private, env.capsule, env.wrapped, envelope_context(file, keys, env.id))
