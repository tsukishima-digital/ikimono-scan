"""Exercise the workflow's download and digest check with a local fake release."""

import hashlib
import json
import os
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).parents[2]


@pytest.mark.parametrize("tamper", [None, "version", "manifest", "model"])
def test_pinned_release_download(tmp_path, tamper):
    workflow = yaml.safe_load((ROOT / ".github/workflows/upload-model.yml").read_text())
    step = next(s for s in workflow["jobs"]["upload"]["steps"] if "GH_TOKEN" in s.get("env", {}))
    release = tmp_path / "release"
    release.mkdir()
    filename = "species-v1.2.3.onnx"
    (release / filename).write_bytes(b"wrong" if tamper == "model" else b"model")
    manifest = {
        "version": "1.2.3",
        "modelUrl": f"/models/{filename}",
        "sha256": hashlib.sha256(b"model").hexdigest(),
        "source": "/models/v1.2.3.md",
        "license": "CC-BY-NC-4.0",
        "imageSize": 320,
        "minimumConfidence": 0.6,
        "classes": [{"id": "494519", "scientificName": "Aromia bungii"}],
    }
    digest = hashlib.sha256(json.dumps(manifest).encode()).hexdigest()
    if tamper == "manifest":
        manifest["classes"][0]["id"] = "1"
    (release / "manifest.json").write_text(json.dumps(manifest))
    gh = tmp_path / "gh"
    gh.write_text(
        "#!/bin/sh\n"
        'test "$*" = "release download model-v1.2.3 --repo test/repo '
        '--pattern manifest.json --pattern species-v1.2.3.onnx" || exit 1\n'
        'cp "$RUNNER_TEMP/release/"* .\n'
    )
    gh.chmod(0o700)
    test = subprocess.run(
        ["bash", "-c", step["run"]],
        cwd=tmp_path,
        env={
            "PATH": f"{tmp_path}:{os.environ['PATH']}",
            "RUNNER_TEMP": str(tmp_path),
            "GITHUB_REPOSITORY": "test/repo",
            "GITHUB_WORKSPACE": str(ROOT),
            "VERSION": "../1.2.3" if tamper == "version" else "1.2.3",
            "MANIFEST_SHA256": digest,
        },
        capture_output=True,
        text=True,
        check=False,
    )
    assert (test.returncode == 0) == (tamper is None), test.stderr
