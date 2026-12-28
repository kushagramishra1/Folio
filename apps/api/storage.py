"""Server-owned paths. Never expose an object key or bearer secret to a browser."""

import os, re, httpx
from db import local


def endpoint(org, digest):
    host = os.environ["SUPABASE_URL"].rstrip("/")
    bucket = os.environ["STORAGE_BUCKET"]
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", host) or not re.fullmatch(
        "[a-z0-9_-]+", bucket
    ):
        raise RuntimeError("Invalid storage host or bucket")
    if not re.fullmatch("[a-f0-9-]{36}", org) or not re.fullmatch("[a-f0-9]{64}", digest):
        raise ValueError("Invalid storage path")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return f"{host}/storage/v1/object/{bucket}/{org}/{digest}", {
        "apikey": key,
        "Authorization": "Bearer " + key,
    }


def put(org, digest, data):
    if local:
        return data
    url, headers = endpoint(org, digest)
    r = httpx.post(
        url,
        headers={**headers, "Content-Type": "application/octet-stream"},
        content=data,
        timeout=25,
    )
    r.raise_for_status()
    return b""


def get(doc):
    if doc["original"]:
        return doc["original"]
    import hashlib

    url, headers = endpoint(doc["org"], doc["digest"])
    r = httpx.get(url, headers=headers, timeout=25)
    r.raise_for_status()
    if hashlib.sha256(r.content).hexdigest() != doc["digest"]:
        raise ValueError("Original checksum mismatch")
    return r.content
