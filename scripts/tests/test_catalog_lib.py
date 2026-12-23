"""Unit tests for scripts/catalog_lib.py."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from catalog_lib import (  # noqa: E402
    appearance_from_words,
    aspect_label,
    bundled_group_index,
    parse_name,
    resolution_label,
    slugify,
    tone_for,
)

META = json.loads((ROOT / "scripts" / "metadata.json").read_text())
VERSIONS = META["versions"]


def test_slugify():
    assert slugify("26-Tahoe-Light-6K") == "26-tahoe-light-6k"
    assert slugify("Earth and Moon") == "earth-and-moon"
    assert slugify("10-0_10.1") == "10-0-10-1"


def test_parse_name_system_and_bundled():
    tahoe = parse_name("26-Tahoe-Beach-Dawn", VERSIONS)
    assert tahoe.title == "Tahoe Beach Dawn"
    assert tahoe.version_key == "26"

    mojave = parse_name("10-14-Day-6k", VERSIONS)
    assert mojave.title == "Mojave Day"
    assert mojave.version_key == "10.14"

    cheetah = parse_name("10-0_10.1", VERSIONS)
    assert cheetah.title == "Cheetah & Puma"
    assert cheetah.version_key == "10.0"

    bundled = parse_name("Earth and Moon", VERSIONS)
    assert bundled.title == "Earth and Moon"
    assert bundled.version_key is None


def test_appearance_and_tone():
    assert appearance_from_words(("tahoe", "light")) == "light"
    assert appearance_from_words(("mojave", "night")) == "dark"
    assert appearance_from_words(("high", "sierra")) is None
    assert tone_for("dark", 0.9) == ("dark", "name")
    assert tone_for(None, 0.2) == ("dark", "measured")
    assert tone_for(None, 0.7) == ("light", "measured")


def test_aspect_and_resolution_labels():
    assert aspect_label(6016, 6016) == "1:1"
    assert aspect_label(6016, 3384) == "16:9"
    assert aspect_label(5120, 3200) == "16:10"
    assert aspect_label(5120, 3840) == "4:3"
    assert resolution_label(6016, 3384) == "6K"
    assert resolution_label(5120, 2880) == "5K"
    assert resolution_label(3840, 2160) == "4K"
    assert resolution_label(3200, 2000) == "< 4K"


def test_bundled_group_index():
    idx = bundled_group_index(META["bundledGroups"])
    assert idx["Earth and Moon"] == "Space"
    assert idx["Abstract 1"] == "Abstract"
