#!/usr/bin/env python3
"""Build the wallpaper catalog and WebP previews.

Scans the repository root for wallpapers, never modifies the originals and
writes:

* ``web/public/previews/<slug>-<width>.webp`` — responsive previews
* ``web/src/data/catalog.json`` — metadata consumed by the Astro site
* ``web/public/og.jpg`` — Open Graph image

The run is incremental: a manifest keyed by the SHA-256 of each original lets
unchanged files be skipped (also across CI runs via ``actions/cache``).

Usage: python scripts/build_catalog.py [--force] [--jobs N]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps, ImageStat

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:  # pragma: no cover - HEIC support is optional locally
    pillow_heif = None

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog_lib import (  # noqa: E402
    FORMAT_NAMES,
    appearance_from_words,
    aspect_label,
    bundled_group_index,
    is_image,
    parse_name,
    resolution_label,
    slugify,
    tone_for,
)

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
PREVIEW_DIR = WEB / "public" / "previews"
CATALOG_PATH = WEB / "src" / "data" / "catalog.json"
MANIFEST_PATH = WEB / ".cache" / "previews-manifest.json"
OG_PATH = WEB / "public" / "og.jpg"
METADATA_PATH = ROOT / "scripts" / "metadata.json"

PREVIEW_WIDTHS = (480, 960, 1600, 2560)
QUALITY = {480: 72, 960: 76, 1600: 80, 2560: 82}
MANIFEST_VERSION = 2


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def process(path_str: str, slug: str) -> dict:
    """Decode one original, write its previews and measure pixel stats."""
    path = Path(path_str)
    with Image.open(path) as im:
        width, height = im.size
        if im.format == "JPEG":
            im.draft("RGB", (PREVIEW_WIDTHS[-1], PREVIEW_WIDTHS[-1]))
        im = ImageOps.exif_transpose(im)
        has_alpha = im.mode in ("RGBA", "LA") or "transparency" in im.info
        im = im.convert("RGBA" if has_alpha else "RGB")

        written: dict[str, dict] = {}
        current = im
        for w in sorted(PREVIEW_WIDTHS, reverse=True):
            target_w = min(w, width)
            target_h = round(height * target_w / width)
            if current.width != target_w:
                current = current.resize((target_w, target_h), Image.LANCZOS)
            out = PREVIEW_DIR / f"{slug}-{w}.webp"
            current.save(out, "WEBP", quality=QUALITY[w], method=5)
            written[str(w)] = {"w": target_w, "h": target_h}

        rgb = current.convert("RGB")
        r, g, b = (int(c) for c in rgb.resize((1, 1), Image.BOX).getpixel((0, 0)))
        luminance = ImageStat.Stat(rgb.convert("L")).mean[0] / 255

    return {
        "width": width,
        "height": height,
        "color": f"#{r:02x}{g:02x}{b:02x}",
        "luminance": round(luminance, 3),
        "previews": written,
    }


def build_og(src_preview: Path) -> None:
    with Image.open(src_preview) as im:
        og = ImageOps.fit(im.convert("RGB"), (1200, 630), Image.LANCZOS)
        og.save(OG_PATH, "JPEG", quality=82, optimize=True, progressive=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="regenerate all")
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    args = parser.parse_args()

    meta = json.loads(METADATA_PATH.read_text())
    versions: dict[str, dict] = meta["versions"]
    groups = bundled_group_index(meta["bundledGroups"])
    group_categories: dict[str, str] = meta["groupCategories"]
    overrides: dict[str, str | None] = meta.get("categoryOverrides", {})
    by_title: dict[str, str] = meta.get("categoryByTitle", {})

    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    CATALOG_PATH.parent.mkdir(parents=True, exist_ok=True)

    manifest: dict = {}
    if MANIFEST_PATH.exists() and not args.force:
        loaded = json.loads(MANIFEST_PATH.read_text())
        if loaded.get("version") == MANIFEST_VERSION:
            manifest = loaded.get("files", {})

    files = sorted((p for p in ROOT.iterdir() if is_image(p)), key=lambda p: p.name)
    if not files:
        print("No images found", file=sys.stderr)
        return 1

    slugs: dict[str, str] = {}
    for p in files:
        slug = slugify(p.stem)
        if slug in slugs.values():
            slug = slugify(p.name)
        slugs[p.name] = slug

    hashes = {p.name: sha256(p) for p in files}
    todo = []
    for p in files:
        entry = manifest.get(p.name)
        fresh = (
            entry
            and entry.get("sha256") == hashes[p.name]
            and entry.get("slug") == slugs[p.name]
            and all(
                (PREVIEW_DIR / f"{slugs[p.name]}-{w}.webp").exists()
                for w in PREVIEW_WIDTHS
            )
        )
        if not fresh:
            todo.append(p)

    print(f"{len(files)} images, {len(todo)} to process")
    started = time.time()
    if todo:
        with ProcessPoolExecutor(max_workers=args.jobs) as pool:
            futures = {
                p.name: pool.submit(process, str(p), slugs[p.name]) for p in todo
            }
            for name, fut in futures.items():
                stats = fut.result()
                manifest[name] = {
                    "sha256": hashes[name],
                    "slug": slugs[name],
                    **stats,
                }
                print(f"  ✓ {name}")
    print(f"Previews ready in {time.time() - started:.1f}s")

    # Remove stale previews / manifest entries.
    names = {p.name for p in files}
    manifest = {k: v for k, v in manifest.items() if k in names}
    keep = {f"{slugs[n]}-{w}.webp" for n in names for w in PREVIEW_WIDTHS}
    for stale in PREVIEW_DIR.glob("*.webp"):
        if stale.name not in keep:
            stale.unlink()

    items = []
    for p in files:
        m = manifest[p.name]
        info = parse_name(p.stem, versions)
        version = versions.get(info.version_key) if info.version_key else None
        group = groups.get(p.stem)
        if p.name in overrides:
            category = overrides[p.name]
        elif info.title in by_title:
            category = by_title[info.title]
        else:
            category = group_categories.get(group) if group else None
        appearance = appearance_from_words(info.words)
        tone, tone_source = tone_for(appearance, m["luminance"])
        w, h = m["width"], m["height"]
        items.append(
            {
                "id": m["slug"],
                "file": p.name,
                "title": info.title,
                "collection": "system" if version else "bundled",
                "group": group,
                "version": (
                    {
                        "key": info.version_key,
                        "label": version["label"],
                        "name": version["name"],
                    }
                    if version
                    else None
                ),
                "year": version["year"] if version else None,
                "category": category,
                "appearance": appearance,
                "tone": tone,
                "toneSource": tone_source,
                "width": w,
                "height": h,
                "aspect": round(w / h, 4),
                "aspectLabel": aspect_label(w, h),
                "resolution": resolution_label(w, h),
                "format": FORMAT_NAMES[p.suffix.lower()],
                "bytes": p.stat().st_size,
                "dynamic": p.suffix.lower() in (".heic", ".heif"),
                "color": m["color"],
                "previews": [
                    {
                        "src": f"previews/{m['slug']}-{pw}.webp",
                        "width": m["previews"][str(pw)]["w"],
                        "height": m["previews"][str(pw)]["h"],
                    }
                    for pw in PREVIEW_WIDTHS
                ],
            }
        )

    def version_rank(item: dict) -> tuple:
        if not item["version"]:
            return (1, 0, 0)
        major, _, minor = item["version"]["key"].partition(".")
        return (0, -int(major), -int(minor or 0))

    items.sort(key=lambda i: (version_rank(i), i["title"].lower(), -i["width"]))
    for order, item in enumerate(items):
        item["order"] = order

    CATALOG_PATH.write_text(
        json.dumps({"count": len(items), "items": items},
                   ensure_ascii=False, indent=1) + "\n"
    )
    MANIFEST_PATH.write_text(
        json.dumps({"version": MANIFEST_VERSION, "files": manifest}, indent=1) + "\n"
    )
    build_og(PREVIEW_DIR / f"{items[0]['id']}-1600.webp")
    print(f"Catalog: {len(items)} items → {CATALOG_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
