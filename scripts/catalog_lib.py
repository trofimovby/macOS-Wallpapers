"""Pure helpers that derive wallpaper metadata from file names and pixels.

Everything here is deterministic and side-effect free so it can be unit-tested
(see ``scripts/tests``). Nothing is guessed: if a characteristic cannot be
derived from the file name, the curated ``metadata.json`` or the pixels, the
field is left empty (``None``).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}
FORMAT_NAMES = {
    ".jpg": "JPEG",
    ".jpeg": "JPEG",
    ".png": "PNG",
    ".heic": "HEIC",
    ".heif": "HEIF",
    ".webp": "WebP",
}

# Common display ratios, checked in this order.
KNOWN_RATIOS: list[tuple[str, float]] = [
    ("1:1", 1.0),
    ("16:9", 16 / 9),
    ("16:10", 16 / 10),
    ("4:3", 4 / 3),
    ("3:2", 3 / 2),
    ("21:9", 21 / 9),
]

LIGHT_WORDS = {"light", "day", "dawn"}
DARK_WORDS = {"dark", "night"}
SIZE_TOKENS = re.compile(r"^\d+k$", re.IGNORECASE)

SYSTEM_RE = re.compile(
    r"^(?P<major>\d{2})(?:-(?P<minor>\d{1,2}))?(?:_10[.\-]1)?(?P<rest>(?:-.+)?)$"
)


@dataclass(frozen=True)
class NameInfo:
    title: str
    version_key: str | None
    words: tuple[str, ...]


def slugify(stem: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")
    return slug or "image"


def version_key_for(major: int, minor: int | None) -> str:
    if major >= 11:
        return str(major)
    return f"{major}.{minor if minor is not None else 0}"


def parse_name(stem: str, versions: dict[str, dict]) -> NameInfo:
    """Derive a human title and macOS version key from a file stem."""
    match = SYSTEM_RE.match(stem)
    if match:
        key = version_key_for(
            int(match["major"]), int(match["minor"]) if match["minor"] else None
        )
        if key in versions:
            codename: str = versions[key]["name"]
            rest = [
                t
                for t in match["rest"].split("-")
                if t and not SIZE_TOKENS.match(t)
            ]
            code_tokens = codename.lower().split()
            lowered = [t.lower() for t in rest]
            # Drop the codename if the file name repeats it (e.g. "13-Ventura-Dark").
            for i in range(len(lowered) - len(code_tokens) + 1):
                if lowered[i : i + len(code_tokens)] == code_tokens:
                    rest = rest[:i] + rest[i + len(code_tokens) :]
                    break
            title = " ".join([codename, *(t.capitalize() for t in rest)]).strip()
            return NameInfo(title, key, tuple(w.lower() for w in title.split()))

    title = re.sub(r"[_\-]+", " ", stem).strip()
    return NameInfo(title, None, tuple(w.lower() for w in title.split()))


def appearance_from_words(words: tuple[str, ...]) -> str | None:
    s = set(words)
    if s & LIGHT_WORDS and not s & DARK_WORDS:
        return "light"
    if s & DARK_WORDS and not s & LIGHT_WORDS:
        return "dark"
    return None


def aspect_label(width: int, height: int, tolerance: float = 0.02) -> str:
    ratio = width / height
    for label, value in KNOWN_RATIOS:
        if abs(ratio - value) / value <= tolerance:
            return label
    frac = Fraction(width, height).limit_denominator(32)
    return f"{frac.numerator}:{frac.denominator}"


def resolution_label(width: int, height: int) -> str:
    longest = max(width, height)
    if longest >= 5800:
        return "6K"
    if longest >= 4800:
        return "5K"
    if longest >= 3800:
        return "4K"
    return "< 4K"


def tone_for(appearance: str | None, luminance: float) -> tuple[str, str]:
    """Return (tone, source). File naming wins; otherwise measured luminance."""
    if appearance:
        return appearance, "name"
    return ("dark" if luminance < 0.42 else "light"), "measured"


def is_image(path: Path) -> bool:
    return (
        path.is_file()
        and not path.name.startswith(".")
        and path.suffix.lower() in IMAGE_EXTENSIONS
    )


def bundled_group_index(groups: dict[str, list[str]]) -> dict[str, str]:
    return {stem: group for group, stems in groups.items() for stem in stems}
