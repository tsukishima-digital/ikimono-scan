"""Upload a verified ONNX model to R2 and stage its manifest for deployment."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
from typing import Protocol

if __package__:
    from scripts.verify_model_release import model_filename, verify
else:
    from verify_model_release import model_filename, verify

REPOSITORY_ROOT = Path(__file__).parents[1]
DEFAULT_BUCKET = "ikimono-scan-models"
DEFAULT_TRACKED_MANIFEST = REPOSITORY_ROOT / "web/public/models/manifest.json"


class ModelRemote(Protocol):
    def upload_if_missing(self, model: Path, digest: str) -> None: ...

    def download_sha256(self, key: str) -> str: ...


class WranglerR2Remote:
    """Access the production model bucket through the local Wrangler login."""

    def __init__(self, *, bucket: str) -> None:
        self.bucket = bucket

    def upload_if_missing(self, model: Path, digest: str) -> None:
        subprocess.run(
            ["node", "web/scripts/put-model.mjs", self.bucket, str(model.resolve()), digest],
            cwd=REPOSITORY_ROOT,
            check=True,
        )

    def download_sha256(self, key: str) -> str:
        result = self._get(key)
        if result.returncode != 0:
            raise RuntimeError(result.stderr.decode(errors="replace").strip())
        return hashlib.sha256(result.stdout).hexdigest()

    def _get(self, key: str) -> subprocess.CompletedProcess[bytes]:
        return subprocess.run(
            [
                "npm",
                "--prefix",
                "web",
                "exec",
                "--",
                "wrangler",
                "r2",
                "object",
                "get",
                f"{self.bucket}/{key}",
                "--remote",
                "--pipe",
            ],
            cwd=REPOSITORY_ROOT,
            capture_output=True,
            check=False,
        )


class ModelPublisher:
    def __init__(self, *, remote: ModelRemote) -> None:
        self.remote = remote

    def check_uploaded(self, manifest: dict) -> None:
        """Read the versioned object without requiring an active production website."""
        key = model_filename(manifest)
        if self.remote.download_sha256(key) != manifest["sha256"].lower():
            raise ValueError(f"The remote model SHA-256 differs for {key}. Use a new version.")

    def publish(
        self,
        *,
        manifest_path: Path,
        model_path: Path,
        tracked_manifest_path: Path,
    ) -> None:
        manifest = verify(manifest_path, model_path)
        if tracked_manifest_path.exists():
            current = json.loads(tracked_manifest_path.read_text(encoding="utf-8"))
            if current != manifest and _version(manifest) <= _version(current):
                raise ValueError("Choose a new model version before changing the release")

        digest = manifest["sha256"].lower()
        self.remote.upload_if_missing(model_path, digest)
        self.check_uploaded(manifest)

        # Publish only the verified mapping, even if the bundle changes during upload.
        tracked_manifest_path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=tracked_manifest_path.parent) as directory:
            staged = Path(directory) / "manifest.json"
            staged.write_text(
                json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
            staged.replace(tracked_manifest_path)


def _version(manifest: dict) -> tuple[int, ...]:
    return tuple(map(int, manifest["version"].split(".")))


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Upload a verified ONNX model and stage its manifest for deployment."
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--bundle-dir", type=Path)
    mode.add_argument(
        "--check-upload",
        action="store_true",
        help="Only check that R2 contains the exact bytes referenced by the tracked manifest.",
    )
    parser.add_argument("--bucket", default=DEFAULT_BUCKET)
    parser.add_argument("--tracked-manifest", type=Path, default=DEFAULT_TRACKED_MANIFEST)
    args = parser.parse_args()

    publisher = ModelPublisher(remote=WranglerR2Remote(bucket=args.bucket))
    if args.check_upload:
        manifest = json.loads(args.tracked_manifest.read_text(encoding="utf-8"))
        publisher.check_uploaded(manifest)
        print(f"Verified R2 object {model_filename(manifest)}")
        return 0

    manifest_path = args.bundle_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    model_path = manifest_path.parent / model_filename(manifest)
    publisher.publish(
        manifest_path=manifest_path,
        model_path=model_path,
        tracked_manifest_path=args.tracked_manifest,
    )
    print(f"Verified {model_path.name} and staged {args.tracked_manifest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
