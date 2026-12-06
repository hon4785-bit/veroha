import hashlib
import json
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PACKAGER = ROOT / "package.py"


class PackageTests(unittest.TestCase):
    def test_packages_only_proxy_sources_and_public_ca_material(self):
        with tempfile.TemporaryDirectory(prefix="veroha-proxy-package-test-") as directory:
            temp = Path(directory)
            ca_key = temp / "synthetic-ca.key"
            ca_pem = temp / "synthetic-ca.pem"
            archive = temp / "proxy.zip"
            subprocess.run(
                [
                    "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                    "-keyout", str(ca_key), "-out", str(ca_pem), "-days", "1",
                    "-subj", "/CN=Temporary Package Test CA",
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            result = subprocess.run(
                ["python3", str(PACKAGER), str(ca_pem), str(archive)],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertEqual(result.stdout, "")
            self.assertEqual(result.stderr, "")
            with zipfile.ZipFile(archive) as package:
                self.assertEqual(
                    set(package.namelist()),
                    {"index.mjs", "proxy.mjs", "ca-bundle.pem", "manifest.json"},
                )
                packaged_ca = package.read("ca-bundle.pem")
                self.assertNotIn(b"PRIVATE KEY", packaged_ca)
                manifest = json.loads(package.read("manifest.json"))
                self.assertEqual(manifest["caBundleSha256"], hashlib.sha256(ca_pem.read_bytes()).hexdigest())

    def test_rejects_private_key_material_and_relative_paths(self):
        with tempfile.TemporaryDirectory(prefix="veroha-proxy-package-negative-") as directory:
            temp = Path(directory)
            ca_pem = temp / "invalid-ca.pem"
            archive = temp / "proxy.zip"
            ca_pem.write_text(
                "-----BEGIN CERTIFICATE-----\npublic\n-----END CERTIFICATE-----\n"
                "-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----\n"
            )
            result = subprocess.run(
                ["python3", str(PACKAGER), str(ca_pem), str(archive)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(archive.exists())

            relative = subprocess.run(
                ["python3", str(PACKAGER), str(ca_pem), "relative.zip"],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(relative.returncode, 0)


if __name__ == "__main__":
    unittest.main()
