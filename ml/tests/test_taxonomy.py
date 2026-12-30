import json
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import pytest
from ikimono_scan_ml import taxonomy
from ikimono_scan_ml.taxonomy import _taxon_id


def test_taxon_id_uses_the_stable_inaturalist_identifier() -> None:
    assert _taxon_id("494519_aromia_bungii") == "494519"


def test_taxon_id_rejects_an_unlinked_class_label() -> None:
    try:
        _taxon_id("aromia_bungii")
    except ValueError as error:
        assert "Unsupported class label" in str(error)
    else:
        raise AssertionError("Expected a class label without a taxon ID to fail")


def test_catalog_requests_japanese_names_for_japan(tmp_path: Path) -> None:
    checkpoint = {"classes": ["494519_aromia_bungii", "932028_papilio_okinawensis"]}
    taxon = {
        "id": 494519,
        "name": "Aromia bungii",
        "preferred_common_name": "クビアカツヤカミキリ",
        "rank": "species",
        "is_active": True,
    }
    butterfly = {
        "id": 932028,
        "name": "Papilio okinawensis",
        "preferred_common_name": "オキナワカラスアゲハ旧名",
        "rank": "species",
        "is_active": True,
    }
    response = BytesIO(json.dumps({"results": [butterfly, taxon]}).encode())
    with (
        patch.object(taxonomy, "load_checkpoint", return_value=checkpoint),
        patch.object(taxonomy, "urlopen", return_value=response) as request,
    ):
        output = taxonomy.refresh_japanese_catalog(
            checkpoint_path="test.pt", output_path=tmp_path / "ja.json"
        )
    url = urlparse(request.call_args.args[0].full_url)
    assert url.path == "/v2/taxa/494519,932028"
    query = parse_qs(url.query)
    assert query["preferred_place_id"] == ["6737"]
    assert query["locale"] == ["ja"]
    assert "preferred_common_name" in query["fields"][0].split(",")
    catalog = json.loads(output.read_text(encoding="utf-8"))
    assert catalog["preferredPlaceId"] == 6737
    assert catalog["taxa"]["494519"]["commonName"] == "クビアカツヤカミキリ"
    assert catalog["taxa"]["932028"]["commonName"] == "オキナワカラスアゲハ"


def test_taxonomy_changes_require_review_before_replacing_catalog(tmp_path: Path) -> None:
    checkpoint = {"classes": ["494519_aromia_bungii"]}
    taxon = {"id": 494519, "rank": "species", "is_active": False}
    response = BytesIO(json.dumps({"results": [taxon]}).encode())
    output = tmp_path / "ja.json"
    output.write_text("previous", encoding="utf-8")
    with (
        patch.object(taxonomy, "load_checkpoint", return_value=checkpoint),
        patch.object(taxonomy, "urlopen", return_value=response),
        pytest.raises(RuntimeError, match="494519"),
    ):
        taxonomy.refresh_japanese_catalog(checkpoint_path="test.pt", output_path=output)
    assert output.read_text(encoding="utf-8") == "previous"


def test_japanese_catalog_covers_the_current_release_classes() -> None:
    catalog_path = Path(__file__).parents[1] / "taxonomy" / "ja.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    assert catalog["preferredPlaceId"] == 6737
    taxa = catalog["taxa"]

    manifest = Path(__file__).parents[2] / "web/public/models/manifest.json"
    classes = json.loads(manifest.read_text(encoding="utf-8"))["classes"]
    assert len(classes) == len(taxa)
    assert {item["id"]: {k: v for k, v in item.items() if k != "id"} for item in classes} == taxa
    assert taxa["494519"]["commonName"] == "クビアカツヤカミキリ"
    assert taxa["499267"]["commonName"] == "ガムシ"
