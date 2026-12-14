import base64
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parents[2]


class ConfigurationError(RuntimeError):
    pass


NETWORKS = {"hardhat": 31337, "sepolia": 11155111}
NETWORK = os.getenv("SECURESHARE_NETWORK", "hardhat")
ON_RENDER = os.getenv("RENDER") == "true"
if NETWORK not in NETWORKS:
    raise ConfigurationError("Select hardhat or sepolia")
if ON_RENDER:
    if NETWORK != "sepolia":
        raise ConfigurationError("Render requires SECURESHARE_NETWORK=sepolia")
elif NETWORK == "sepolia":
    # The full profile includes blank application settings so a blockchain-only
    # setup cannot accidentally inherit local storage and database credentials.
    load_dotenv(BACKEND / ".env.sepolia", interpolate=False, override=True)
else:
    load_dotenv(BACKEND / ".env", interpolate=False)


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise ConfigurationError(f"Configure {name}")
    return value


def database_url():
    try:
        url = make_url(required("DATABASE_URL"))
        if (url.get_backend_name() != "postgresql" or not url.host
                or not url.host.endswith(".neon.tech") or not url.database
                or not url.password or not url.username
                or set(url.query) - {"sslmode", "channel_binding"}
                or url.query.get("sslmode") not in ("require", "verify-full")):
            raise ValueError()
        return url.set(drivername="postgresql+psycopg")
    except Exception:
        raise ConfigurationError("Configure a Neon PostgreSQL TLS connection") from None


def custody_key():
    try:
        value = base64.b64decode(required("KEY_PROTECTION_KEY"), validate=True)
        if len(value) == 32:
            return value
    except ValueError:
        pass
    raise ConfigurationError("Configure a base64-encoded 256-bit custody key")


def jwt_key():
    key = required("JWT_SECRET_KEY")
    if len(key.encode()) < 32 or os.getenv("JWT_ALGORITHM", "HS256") != "HS256":
        raise ConfigurationError("Configure HS256 and a strong JWT secret")
    return key


def number(name, default, maximum):
    try:
        value = int(os.getenv(name, str(default)))
        if 1 <= value <= maximum:
            return value
    except ValueError:
        pass
    raise ConfigurationError(f"Invalid {name}")


def sizes():
    return (number("MAX_UPLOAD_SIZE_MB", 25 if ON_RENDER else 100, 25 if ON_RENDER else 1024) * 1048576,
            number("CHUNK_SIZE_MB", 5, 5 if ON_RENDER else 64) * 1048576)


def frontend_origins():
    origins = []
    for value in os.getenv("FRONTEND_ORIGINS", "").split(","):
        origin = value.strip()
        if not origin:
            continue
        try:
            url = urlsplit(origin)
            if (not re.fullmatch(r"https?://[A-Za-z0-9.-]+(?::[0-9]+)?", origin)
                    or not url.hostname or url.port == 0
                    or (url.scheme == "http" and url.hostname not in ("localhost", "127.0.0.1"))):
                raise ValueError
        except ValueError:
            raise ConfigurationError("Expected explicit HTTPS or loopback frontend origins") from None
        origins.append(origin)
    return origins


def gateway_url():
    value = required("PINATA_GATEWAY_URL")
    if re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.mypinata\.cloud/?", value, re.I):
        value = "https://" + value
    url = urlsplit(value)
    if (url.scheme != "https" or not url.hostname or url.username or url.password
            or url.query or url.fragment or url.path.strip("/")):
        raise ConfigurationError("Configure an HTTPS Pinata gateway origin")
    return url.geturl().rstrip("/")


def blockchain_rpc():
    chain_id = NETWORKS[NETWORK]
    if required("BLOCKCHAIN_CHAIN_ID") != str(chain_id):
        raise ConfigurationError("Blockchain chain ID does not match selected network")
    url = required("BLOCKCHAIN_RPC_URL")
    if NETWORK == "hardhat":
        if url != "http://127.0.0.1:8545":
            raise ConfigurationError("Configure the loopback Hardhat RPC")
    elif not re.fullmatch(r"https://eth-sepolia\.g\.alchemy\.com/v2/[A-Za-z0-9_-]+", url):
        raise ConfigurationError("Configure the Ethereum Sepolia Alchemy HTTPS RPC")
    return chain_id, url
