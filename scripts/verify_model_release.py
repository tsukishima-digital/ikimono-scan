"""Verify a model release bundle before it can be published to R2."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

VERSION = re.compile(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def model_filename(manifest: dict) -> str:
    version = manifest.get("version")
    if not isinstance(version, str) or not VERSION.fullmatch(version):
        raise ValueError("Model version must have the form X.Y.Z")
    for prefix in ("species", "beetles"):
        name = f"{prefix}-v{version}.onnx"
        if manifest.get("modelUrl") == f"/models/{name}":
            return name
    raise ValueError("Manifest modelUrl must match the model version")


def verify(manifest_path: Path, model_path: Path) -> dict:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    required = {
        "version",
        "modelUrl",
        "sha256",
        "license",
        "source",
        "classes",
        "imageSize",
        "minimumConfidence",
    }
    missing = sorted(required - manifest.keys())
    if missing:
        raise ValueError(f"Manifest is missing: {', '.join(missing)}")
    license_name = manifest["license"]
    if not isinstance(license_name, str) or license_name.strip().upper() in ("", "UNPUBLISHED"):
        raise ValueError("Model license must be resolved before publication")
    if not isinstance(manifest["source"], str) or not manifest["source"].strip():
        raise ValueError("Manifest source must be provided")
    if model_filename(manifest) != model_path.name:
        raise ValueError("Manifest modelUrl does not match the model filename")
    if model_path.is_symlink() or not model_path.is_file():
        raise ValueError("Expected a regular model file in the bundle")
    if not model_path.stat().st_size or str(manifest["sha256"]).lower() != sha256(model_path):
        raise ValueError("Model SHA-256 does not match the manifest")
    if type(manifest["imageSize"]) is not int or manifest["imageSize"] < 1:
        raise ValueError("Manifest imageSize must be a positive integer")
    threshold = manifest["minimumConfidence"]
    if type(threshold) not in (int, float) or not 0 <= threshold <= 1:
        raise ValueError("Invalid minimumConfidence")
    if "evaluation" in manifest:
        evaluation = manifest["evaluation"]
        if (
            not isinstance(evaluation, dict)
            or type(evaluation.get("validationImages")) is not int
            or evaluation["validationImages"] < 1
            or any(
                type(evaluation.get(key)) not in (int, float) or not 0 <= evaluation[key] <= 1
                for key in ("accuracy", "macroF1")
            )
        ):
            raise ValueError("Invalid model evaluation")
    if not isinstance(manifest["classes"], list) or not manifest["classes"]:
        raise ValueError("Manifest classes must not be empty")
    ids = set()
    for label in manifest["classes"]:
        if not isinstance(label, dict):
            raise ValueError("Expected a class object")
        taxon = label.get("id")
        if not isinstance(taxon, str) or not re.fullmatch(r"[1-9][0-9]*", taxon) or taxon in ids:
            raise ValueError("Expected unique positive taxon IDs")
        ids.add(taxon)
        if not isinstance(label.get("scientificName"), str) or not label["scientificName"].strip():
            raise ValueError("Missing scientificName")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path)
    parser.add_argument("model", type=Path)
    arguments = parser.parse_args()
    verify(arguments.manifest, arguments.model)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
