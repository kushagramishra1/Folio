"""Private content-addressed originals and short-lived staging capabilities."""

import hashlib, os, re
import httpx
from db import local


def root():
    return os.environ["SUPABASE_URL"].rstrip("/") + "/storage/v1"


def headers():
    key = os.getenv("SUPABASE_SECRET_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return {
        "apikey": key,
        **({} if key.startswith("sb_secret_") else {"Authorization": "Bearer " + key}),
    }


def bucket(kind="resume"):
    value = os.getenv(
        "SUPABASE_" + kind.upper() + "_BUCKET",
        {"resume": "resumes", "document": "candidate-documents", "report": "reports"}[kind],
    )
    if not re.fullmatch(r"[a-z0-9_-]+", value):
        raise ValueError("Invalid bucket")
    return value


def path(org, digest, kind="resume"):
    if not re.fullmatch("[a-f0-9-]{36}", org) or not re.fullmatch("[a-f0-9]{64}", digest):
        raise ValueError("Invalid storage path")
    return f"{bucket(kind)}/{org}/{digest}"


def sign(org, digest, upload=False, kind="resume"):
    key = path(org, digest, kind)
    route = "/object/upload/sign/" if upload else "/object/sign/"
    data = (
        httpx.post(
            root() + route + key,
            headers=headers(),
            json={} if upload else {"expiresIn": 90, "download": True},
            timeout=8,
        )
        .raise_for_status()
        .json()
    )
    suffix = data["url" if upload else "signedURL"]
    if not suffix.startswith(route + key + "?"):
        raise ValueError("Unexpected signature response")
    return root() + suffix + ("" if upload else "&download=folio")


def put(org, digest, data, kind="resume"):
    if local:
        return data
    r = httpx.post(
        root() + "/object/" + path(org, digest, kind),
        headers={**headers(), "Content-Type": "application/octet-stream", "x-upsert": "true"},
        content=data,
        timeout=20,
    )
    r.raise_for_status()
    return b""


def fetch(org, digest, kind="resume"):
    limit = int(os.getenv("MAX_UPLOAD_SIZE_MB", "8")) * 1048576
    data = bytearray()
    with httpx.stream(
        "GET", root() + "/object/" + path(org, digest, kind), headers=headers(), timeout=15
    ) as r:
        r.raise_for_status()
        for piece in r.iter_bytes(65536):
            if len(data) + len(piece) > limit:
                raise ValueError("Upload too large")
            data.extend(piece)
    return bytes(data)


def get(doc):
    data = doc["original"] or fetch(doc["org"], doc["digest"])
    if hashlib.sha256(data).hexdigest() != doc["digest"]:
        raise ValueError("Original checksum mismatch")
    return data


def remove(org, digest, kind):
    httpx.delete(
        root() + "/object/" + path(org, digest, kind), headers=headers(), timeout=8
    ).raise_for_status()


def healthy():
    try:
        return all(
            httpx.get(root() + "/bucket/" + bucket(k), headers=headers(), timeout=4)
            .raise_for_status()
            .json()["public"]
            is False
            for k in ("resume", "document", "report")
        )
    except Exception:
        return False
