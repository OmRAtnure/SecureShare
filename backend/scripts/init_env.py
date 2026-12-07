"""Create local development secrets once, without printing their values."""
import base64
import secrets
from pathlib import Path

from eth_account import Account

root = Path(__file__).resolve().parents[1]
example = (root / ".env.example").read_text(encoding="utf8")
for name, value in {
    "JWT_SECRET_KEY": secrets.token_urlsafe(48),
    "KEY_PROTECTION_KEY": base64.b64encode(secrets.token_bytes(32)).decode(),
    "BLOCKCHAIN_PRIVATE_KEY": "0x" + Account.create().key.hex().removeprefix("0x"),
}.items():
    example = example.replace(name + "=\n", name + "=" + value + "\n")
try:
    with (root / ".env").open("x", encoding="utf8") as f:
        f.write(example)
    print("Created backend/.env with local development keys.")
except FileExistsError:
    print("Using existing backend/.env.")
