import hashlib
import json
import subprocess
import sys
from pathlib import Path

import pytest

from scripts import publish_model
from scripts.publish_model import ModelPublisher

REPOSITORY_ROOT = Path(__file__).parents[2]


def _bundle(tmp_path: Path) -> tuple[Path, Path]:
    model = tmp_path / "beetles-v1.0.0.onnx"
    model.write_bytes(b"licensed model")
    manifest = tmp_path / "manifest.json"
    manifest.write_text(
        json.dumps(
            {
                "version": "1.0.0",
                "modelUrl": f"/models/{model.name}",
                "sha256": hashlib.sha256(model.read_bytes()).hexdigest(),
                "license": "CC-BY-NC-4.0",
                "source": "audited training set",
                "imageSize": 320,
                "minimumConfidence": 0.6,
                "classes": [{"id": "494519", "scientificName": "Aromia bungii"}],
            }
        )
    )
    return manifest, model


class FakeRemote:
    def __init__(self, *, downloaded: bytes = b"licensed model"):
        self.downloaded = downloaded
        self.checked_keys: list[str] = []
        self.uploads: list[tuple[Path, str]] = []

    def upload_if_missing(self, model: Path, digest: str) -> None:
        self.uploads.append((model, digest))

    def download_sha256(self, key: str) -> str:
        self.checked_keys.append(key)
        return hashlib.sha256(self.downloaded).hexdigest()


def test_deploy_check_only_reads_the_tracked_object(tmp_path: Path, monkeypatch):
    manifest, model = _bundle(tmp_path)
    before = manifest.read_bytes()
    remote = FakeRemote()
    monkeypatch.setattr(publish_model, "WranglerR2Remote", lambda bucket: remote)
    monkeypatch.setattr(
        sys, "argv", ["publish_model.py", "--check-upload", "--tracked-manifest", str(manifest)]
    )

    assert publish_model.main() == 0
    assert remote.checked_keys == [model.name]
    assert not remote.uploads
    assert manifest.read_bytes() == before


def test_deploy_check_rejects_a_different_object(tmp_path: Path):
    manifest, _ = _bundle(tmp_path)
    remote = FakeRemote(downloaded=b"different model")
    with pytest.raises(ValueError, match="remote model SHA-256"):
        ModelPublisher(remote=remote).check_uploaded(json.loads(manifest.read_text()))
    assert not remote.uploads


def test_uploads_verified_model_then_promotes_manifest(tmp_path: Path):
    manifest, model = _bundle(tmp_path)
    tracked_manifest = tmp_path / "tracked" / "manifest.json"
    remote = FakeRemote()

    ModelPublisher(remote=remote).publish(
        manifest_path=manifest,
        model_path=model,
        tracked_manifest_path=tracked_manifest,
    )

    assert remote.uploads == [(model, hashlib.sha256(model.read_bytes()).hexdigest())]
    assert remote.checked_keys == ["beetles-v1.0.0.onnx"]
    assert json.loads(tracked_manifest.read_text()) == json.loads(manifest.read_text())


def test_can_resume_after_a_successful_upload(tmp_path: Path):
    manifest, model = _bundle(tmp_path)
    target = tmp_path / "tracked.json"
    publisher = ModelPublisher(remote=FakeRemote())
    for _ in range(2):
        publisher.publish(manifest_path=manifest, model_path=model, tracked_manifest_path=target)
    assert json.loads(target.read_text()) == json.loads(manifest.read_text())


@pytest.mark.parametrize("tracked_version", ["1.0.0", "1.1.0"])
def test_refuses_reused_or_older_versions_before_remote_access(tmp_path, tracked_version):
    manifest, model = _bundle(tmp_path)
    remote = FakeRemote()
    tracked = tmp_path / "tracked.json"
    current = dict(json.loads(manifest.read_text()), version=tracked_version, source="different")
    tracked.write_text(json.dumps(current))

    with pytest.raises(ValueError, match="new model version"):
        ModelPublisher(remote=remote).publish(
            manifest_path=manifest,
            model_path=model,
            tracked_manifest_path=tracked,
        )
    assert not remote.uploads
    assert json.loads(tracked.read_text()) == current


def test_does_not_promote_manifest_when_remote_hash_differs(tmp_path: Path):
    manifest, model = _bundle(tmp_path)
    tracked_manifest = tmp_path / "tracked.json"

    with pytest.raises(ValueError, match="remote model SHA-256"):
        ModelPublisher(remote=FakeRemote(downloaded=b"wrong")).publish(
            manifest_path=manifest,
            model_path=model,
            tracked_manifest_path=tracked_manifest,
        )

    assert not tracked_manifest.exists()


def test_publish_script_can_be_invoked_directly():
    result = subprocess.run(
        [sys.executable, "scripts/publish_model.py", "--help"],
        cwd=REPOSITORY_ROOT,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr
