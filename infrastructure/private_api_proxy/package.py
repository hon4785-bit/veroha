#!/usr/bin/env python3
"""Package the isolated Lambda and an externally controlled public CA bundle."""

import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path


def fail(message: str) -> None:
    raise SystemExit(message)


def main() -> None:
    if len(sys.argv) != 3:
        fail("Usage: python3 package.py /absolute/path/ca-bundle.pem /absolute/path/proxy.zip")

    ca_path = Path(sys.argv[1])
    archive_path = Path(sys.argv[2])
    if not ca_path.is_absolute() or not archive_path.is_absolute():
        fail("CA bundle and output archive paths must be absolute")
    if ca_path.resolve() == archive_path.resolve():
        fail("CA bundle and output archive paths must be different")

    try:
        ca_bundle = ca_path.read_bytes()
    except OSError:
        fail("Unable to read the controlled public CA bundle")
    try:
        text = ca_bundle.decode("ascii", errors="strict")
    except UnicodeDecodeError:
        fail("The controlled CA bundle must be ASCII PEM")
    certificates = re.findall(
        rb"-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----",
        ca_bundle,
    )
    remainder = re.sub(
        rb"-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----",
        b"",
        ca_bundle,
    )
    if (
        not certificates
        or remainder.strip()
        or b"-----BEGIN PRIVATE KEY-----" in ca_bundle
        or b"-----BEGIN RSA PRIVATE KEY-----" in ca_bundle
        or b"-----BEGIN EC PRIVATE KEY-----" in ca_bundle
    ):
        fail("Bundle must contain only public PEM certificates; private keys are forbidden")

    source_dir = Path(__file__).resolve().parent
    manifest = json.dumps(
        {
            "caBundleSha256": hashlib.sha256(ca_bundle).hexdigest(),
            "handler": "index.handler",
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode()
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in ("index.mjs", "proxy.mjs"):
            archive.write(source_dir / name, name)
        archive.writestr("ca-bundle.pem", text.encode("ascii"))
        archive.writestr("manifest.json", manifest)


if __name__ == "__main__":
    main()
