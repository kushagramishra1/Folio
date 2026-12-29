"""Bounded document subprocess. The host must supply OS-level confinement."""

import json, os, subprocess, sys
from pathlib import Path
from documents import parse


class Quarantined(Exception):
    pass


def scan(data):
    scanner = os.getenv("CLAMSCAN_PATH")
    if not scanner:
        if (
            (os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
            or os.getenv("APP_ENV", "production" if os.getenv("SUPABASE_URL") else "local")
            != "local"
            or os.getenv("ENVIRONMENT", "local") != "local"
        ):
            if os.getenv("ALLOW_UNSCANNED_EXTRACTION") == "true":
                return "Unscanned - original restricted"
            raise Quarantined("CLAMSCAN_PATH missing. Original remains quarantined.")
        return "Skipped in local mode"
    if not Path(scanner).is_absolute():
        raise Quarantined("CLAMSCAN_PATH must be absolute")
    try:
        status = subprocess.run(
            [scanner, "--no-summary", "-"],
            input=data,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30,
        ).returncode
    except (OSError, subprocess.TimeoutExpired):
        raise Quarantined("Scanner unavailable. Original remains quarantined.")
    if status:
        raise Quarantined("Scanner did not clear original. Inspect quarantine.")
    return "Cleared"


def extract(filename, data):
    suffix = Path(filename).suffix.lower()
    # Strict UTF-8 input is handled as pasted text. Never release its original.
    if (
        suffix == ".txt"
        and not os.getenv("CLAMSCAN_PATH")
        and ((os.getenv("VERCEL") or os.getenv("VERCEL_ENV")) or os.getenv("SUPABASE_URL"))
    ):
        output = parse(filename, data)
        output["scan"] = "Text only - original restricted"
        return output
    state = scan(data)
    if suffix == ".txt":
        output = parse(filename, data)
    else:
        env = {
            k: os.environ[k]
            for k in (
                "SYSTEMROOT",
                "PATH",
                "TEMP",
                "TMP",
                "OCR_ENABLED",
                "TESSERACT_PATH",
                "MAX_UPLOAD_SIZE_MB",
                "LANG",
            )
            if k in os.environ
        }
        env["PYTHONPATH"] = os.pathsep.join(sys.path)
        process = subprocess.run(
            [sys.executable, str(Path(__file__).with_name("parser_child.py")), suffix],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=65,
            env=env,
        )
        if process.returncode:
            raise ValueError("Document parser failed")
        output = json.loads(process.stdout)
    output["scan"] = state
    return output
