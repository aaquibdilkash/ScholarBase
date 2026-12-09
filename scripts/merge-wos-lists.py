#!/usr/bin/env python3
"""Merge Clarivate Web of Science Master Journal List exports into one CSV.

The Master Journal List download is served one file per index:
``wos-core_SCIE``, ``wos-core_SSCI``, ``wos-core_AHCI`` and ``wos-core_ESCI``.
Each file uses the same seven columns, so the index only exists in the filename.
This script concatenates any number of such files (or a single already-merged
file), deduplicates journals by ISSN/eISSN, unions their Web of Science
categories and writes a ``Web of Science Index`` column.

Usage::

    python3 scripts/merge-wos-lists.py data/wos-core_SCIE*.csv \\
        data/wos-core_SSCI*.csv data/wos-core_AHCI*.csv data/wos-core_ESCI*.csv

    python3 scripts/merge-wos-lists.py \\
        data/wos-core_masterlistJournals-March2024.csv

The output is ``data/wos-core_masterlistJournals-<YYYY-MM>.csv`` unless
``--output`` is given. The importer loads exactly one file matching
``wos-core_masterlistJournals-*.csv`` from ``data/``.
"""

from __future__ import annotations

import argparse
import csv
import re
import sys
from datetime import date
from pathlib import Path

INDEX_PREFIXES = {
    "wos-core_scie": "SCIE",
    "wos-core_ssci": "SSCI",
    "wos-core_ahci": "AHCI",
    "wos-core_esci": "ESCI",
}
INDEX_ORDER = ["SCIE", "SSCI", "AHCI", "ESCI"]

# Essential Science Indicators field names that leak into a handful of MJL
# records. They are not Web of Science subject categories.
ESI_STRAYS = {
    "Biology & Biochemistry",
    "Clinical Medicine",
    "Economics & Business",
    "Engineering",
    "Geosciences",
    "Social Sciences, General",
}

MONTHS = {
    "january": 1,
    "february": 2,
    "march": 3,
    "april": 4,
    "may": 5,
    "june": 6,
    "july": 7,
    "august": 8,
    "september": 9,
    "october": 10,
    "november": 11,
    "december": 12,
}

REQUIRED_COLUMNS = (
    "Journal title",
    "ISSN",
    "eISSN",
    "Publisher name",
    "Publisher address",
    "Languages",
    "Web of Science Categories",
)
OUTPUT_COLUMNS = (*REQUIRED_COLUMNS, "Web of Science Index")


def normalize_issn(value: str | None) -> str | None:
    """Return the compact eight-character ISSN when its check digit is valid."""
    clean = re.sub(r"[^0-9X]", "", (value or "").upper())
    if len(clean) != 8 or not clean[:7].isdigit():
        return None
    total = sum(int(character) * (8 - index) for index, character in enumerate(clean[:7]))
    remainder = (11 - total % 11) % 11
    expected = "X" if remainder == 10 else str(remainder)
    return clean if clean[7] == expected else None


def format_issn(value: str) -> str:
    return f"{value[:4]}-{value[4:]}" if value else ""


def canonical_category(value: str) -> str:
    """Trim and repair the title-casing quirks in the MJL category strings."""
    text = " ".join(value.split()).strip()
    text = text.replace("Women'S", "Women's")
    text = text.replace(" Of ", " of ")
    return text


def index_from_filename(name: str) -> str | None:
    lowered = name.lower()
    for prefix, index in INDEX_PREFIXES.items():
        if prefix in lowered:
            return index
    return None


def version_from_filenames(paths: list[Path]) -> str:
    for path in paths:
        match = re.search(r"(\d{4})-(\d{2})", path.name)
        if match:
            return f"{match.group(1)}-{match.group(2)}"
        year = re.search(r"(20\d{2})", path.name)
        month = re.search(
            r"(january|february|march|april|may|june|july|august|september|october|november|december)",
            path.name,
            re.IGNORECASE,
        )
        if year and month:
            return f"{year.group(1)}-{MONTHS[month.group(1).lower()]:02d}"
        if year:
            return year.group(1)
    return date.today().strftime("%Y-%m")


def read_file(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        columns = {
            header.strip(): header
            for header in (reader.fieldnames or [])
            if header and header.strip()
        }
        missing = [column for column in REQUIRED_COLUMNS if column not in columns]
        if missing:
            raise SystemExit(f"{path}: missing columns {', '.join(missing)}")
        return [
            {
                label: (raw.get(source) or "").strip()
                for label, source in columns.items()
            }
            for raw in reader
        ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", nargs="+", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--version")
    args = parser.parse_args()

    inputs = [path for path in args.inputs]
    for path in inputs:
        if not path.is_file():
            raise SystemExit(f"Input file not found: {path}")

    version = args.version or version_from_filenames(inputs)
    output = args.output or inputs[0].with_name(
        f"wos-core_masterlistJournals-{version}.csv"
    )
    if output.resolve() in {path.resolve() for path in inputs}:
        raise SystemExit("Output would overwrite an input file")

    records: dict[str, dict[str, object]] = {}
    conflicts: list[tuple[str, str, str]] = []
    input_rows = 0

    for path in inputs:
        file_index = index_from_filename(path.name)
        rows = read_file(path)
        for row in rows:
            title = row["Journal title"].strip()
            if not title:
                continue
            input_rows += 1
            record = records.setdefault(
                title.upper(),
                {
                    "title": title,
                    "issn": "",
                    "eissn": "",
                    "publisher": "",
                    "address": "",
                    "languages": "",
                    "categories": set(),
                    "indexes": set(),
                },
            )
            for field, column in (
                ("issn", "ISSN"),
                ("eissn", "eISSN"),
                ("publisher", "Publisher name"),
                ("address", "Publisher address"),
                ("languages", "Languages"),
            ):
                if not record[field] and row[column]:
                    record[field] = row[column]

            for category in row["Web of Science Categories"].split("|"):
                category = canonical_category(category)
                if category and category not in ESI_STRAYS:
                    record["categories"].add(category)

            if file_index:
                record["indexes"].add(file_index)
            for token in re.split(r"[;|]", row.get("Web of Science Index", "")):
                token = token.strip().upper()
                if token in INDEX_ORDER:
                    record["indexes"].add(token)

    for record in records.values():
        record["issn"] = normalize_issn(record["issn"]) or ""
        record["eissn"] = normalize_issn(record["eissn"]) or ""
        # Online-only journals repeat the print ISSN in both MJL columns.
        if record["issn"] and record["issn"] == record["eissn"]:
            record["eissn"] = ""

    # Two ISSNs in the MJL data are attached to more than one title. Keep the
    # identifier on the record where it is the print ISSN, otherwise on the
    # first record seen, and report the dropped duplicate.
    owners: dict[str, dict[str, object]] = {}
    for record in records.values():
        for field in ("issn", "eissn"):
            identifier = record[field]
            if not identifier:
                continue
            owner = owners.get(identifier)
            if owner is None:
                owners[identifier] = record
                continue
            if owner is record:
                continue
            owner_field = "issn" if owner["issn"] == identifier else "eissn"
            if owner_field == "issn" and field == "eissn":
                record[field] = ""
            elif field == "issn" and owner_field == "eissn":
                owner[owner_field] = ""
                owners[identifier] = record
            else:
                record[field] = ""
            conflicts.append(
                (format_issn(identifier), str(owner["title"]), str(record["title"]))
            )

    output_rows = []
    for record in records.values():
        if not record["issn"] and not record["eissn"]:
            print(
                f"warning: {record['title']} has no valid ISSN/eISSN",
                file=sys.stderr,
            )
        output_rows.append(
            {
                "Journal title": record["title"],
                "ISSN": format_issn(record["issn"]),
                "eISSN": format_issn(record["eissn"]),
                "Publisher name": record["publisher"],
                "Publisher address": record["address"],
                "Languages": record["languages"],
                "Web of Science Categories": " | ".join(
                    sorted(record["categories"], key=str.casefold)
                ),
                "Web of Science Index": ";".join(
                    index for index in INDEX_ORDER if index in record["indexes"]
                ),
            }
        )

    output_rows.sort(key=lambda row: (row["Journal title"].casefold(), row["Journal title"]))

    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(OUTPUT_COLUMNS))
        writer.writeheader()
        writer.writerows(output_rows)

    print(
        f"wrote {len(output_rows)} journals ({input_rows} input rows, "
        f"{input_rows - len(output_rows)} duplicate rows collapsed) to {output}"
    )
    if not any(row["Web of Science Index"] for row in output_rows):
        print(
            "note: no index was found in the input filenames or the "
            "'Web of Science Index' column; the column is empty"
        )
    for identifier, first, second in conflicts:
        print(
            f"warning: {identifier} appears on both {first!r} and {second!r}; "
            "kept on the first",
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
