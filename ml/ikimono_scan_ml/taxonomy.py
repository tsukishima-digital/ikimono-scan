from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from ikimono_scan_ml.checkpoint import load_checkpoint

INAT_TAXA_URL = "https://api.inaturalist.org/v2/taxa"
JAPAN_PLACE_ID = 6737
USER_AGENT = "ikimono-scan/0.1 (https://github.com/tsukishima-digital/ikimono-scan)"
BATCH_SIZE = 30
# The other valid Japanese name in /v1/taxa/932028?all_names=true omits the
# editorial suffix. Use it only while the preferred name includes that suffix.
REVIEWED_NAMES = {("932028", "オキナワカラスアゲハ旧名"): "オキナワカラスアゲハ"}


def refresh_japanese_catalog(*, checkpoint_path: str | Path, output_path: str | Path) -> Path:
    checkpoint = load_checkpoint(checkpoint_path, map_location="cpu")
    taxon_ids = [_taxon_id(label) for label in checkpoint["classes"]]
    if not taxon_ids or len(set(taxon_ids)) != len(taxon_ids):
        raise ValueError("Expected one unique taxon ID per class")
    taxa: dict[str, dict[str, str]] = {}

    query = urlencode(
        {
            "locale": "ja",
            "preferred_place_id": JAPAN_PLACE_ID,
            "fields": "id,name,rank,is_active,preferred_common_name",
        },
        safe=",",
    )
    for offset in range(0, len(taxon_ids), BATCH_SIZE):
        if offset:
            time.sleep(1.1)  # Stay below iNaturalist's recommended 60 requests per minute.
        batch = taxon_ids[offset : offset + BATCH_SIZE]
        request = Request(
            f"{INAT_TAXA_URL}/{','.join(batch)}?{query}",
            headers={"User-Agent": USER_AGENT},
        )
        with urlopen(request, timeout=30) as response:
            payload: dict[str, Any] = json.load(response)
        for result in payload.get("results", []):
            taxon_id = str(result["id"])
            if taxon_id not in batch or taxon_id in taxa:
                raise RuntimeError(f"Unexpected iNaturalist taxon ID: {taxon_id}")
            if result.get("rank") != "species" or not result.get("is_active"):
                raise RuntimeError(f"Review inactive or non-species taxon: {taxon_id}")
            entry = {"scientificName": str(result["name"])}
            if preferred := result.get("preferred_common_name"):
                entry["commonName"] = REVIEWED_NAMES.get((taxon_id, preferred), preferred)
            taxa[taxon_id] = entry

    missing = sorted(set(taxon_ids) - taxa.keys())
    if missing:
        raise RuntimeError(f"iNaturalist did not return taxon IDs: {', '.join(missing)}")

    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "source": INAT_TAXA_URL,
                "locale": "ja",
                "preferredPlaceId": JAPAN_PLACE_ID,
                "taxa": dict(sorted(taxa.items(), key=lambda item: int(item[0]))),
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    return output_path


def _taxon_id(label: str) -> str:
    taxon_id, separator, _ = label.partition("_")
    if not separator or not taxon_id.isdigit():
        raise ValueError(f"Unsupported class label: {label}")
    return taxon_id
