import hashlib
import io
import json
import urllib.request

import pytest

from scripts.verify_public_model import verify_public_model


def _manifest(tmp_path):
    (tmp_path / "v0.1.0.md").write_bytes(b"model card")
    manifest = tmp_path / "manifest.json"
    manifest.write_text(
        json.dumps(
            {
                "version": "0.1.0",
                "source": "/models/v0.1.0.md",
                "modelUrl": "/models/beetles-v0.1.0.onnx",
                "sha256": hashlib.sha256(b"model").hexdigest(),
            }
        )
    )
    return manifest


def _assets(manifest):
    return {
        "https://example.test/models/manifest.json": manifest.read_bytes(),
        "https://example.test/models/v0.1.0.md": b"model card",
        "https://example.test/models/beetles-v0.1.0.onnx": b"model",
    }


def test_public_model_must_match_the_tracked_manifest(tmp_path):
    manifest = _manifest(tmp_path)
    url = verify_public_model(
        manifest,
        public_base_url="https://example.test/",
        download=_assets(manifest).__getitem__,
    )

    assert url == "https://example.test/models/beetles-v0.1.0.onnx"


@pytest.mark.parametrize(
    ("file", "reason"),
    [
        ("manifest.json", "public manifest"),
        ("v0.1.0.md", "public model card"),
        ("beetles-v0.1.0.onnx", "public model SHA-256"),
    ],
)
def test_public_model_rejects_a_stale_file(tmp_path, file, reason):
    manifest = _manifest(tmp_path)
    assets = _assets(manifest)
    assets[f"https://example.test/models/{file}"] = b"{}"
    with pytest.raises(ValueError, match=reason):
        verify_public_model(
            manifest,
            public_base_url="https://example.test/",
            download=assets.__getitem__,
        )


def test_public_model_download_uses_a_browser_compatible_user_agent(tmp_path, monkeypatch):
    requests = []
    manifest = _manifest(tmp_path)
    assets = _assets(manifest)

    class Response(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            self.close()

    def urlopen(request, timeout):
        requests.append(request)
        return Response(assets[request.full_url])

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)

    verify_public_model(
        manifest,
        public_base_url="https://example.test/",
    )

    assert [r.full_url for r in requests] == list(assets)
    assert all(r.get_header("User-agent").startswith("Mozilla/5.0") for r in requests)
