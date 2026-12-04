"""Build a byte index for a verified snapshot of the upstream league CSV."""

import argparse
import datetime
import json
import re
from pathlib import Path
from urllib.request import urlopen


def index_csv(source, commit):
    header = source.readline()
    if header.decode("utf-8-sig").strip() != "Date,Season,HomeTeam,AwayTeam,Score,hGoal,aGoal,Division,Tier,Result,Expunged":
        raise ValueError("Unexpected league archive columns")
    offset = len(header)
    ranges = {}
    previous = ""
    for line in source:
        date = line[:10].decode("ascii")
        if line[10:11] != b"," or datetime.date.fromisoformat(date).isoformat() != date or date < previous:
            raise ValueError(f"Unsorted or invalid fixture date at byte {offset}")
        year = date[:4]
        if year not in ranges:
            ranges[year] = [offset, offset]
        offset += len(line)
        ranges[year][1] = offset - 1
        previous = date
    if not ranges:
        raise ValueError("The archive contains no fixtures")
    return {"commit": commit, "through": previous, "years": ranges}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("commit", help="Full upstream commit SHA")
    parser.add_argument("--csv", type=Path, help="Local copy of League_Results.csv from this commit")
    args = parser.parse_args()
    if not re.fullmatch("[a-f0-9]{40}", args.commit):
        parser.error("Use a full upstream commit SHA")
    url = f"https://raw.githubusercontent.com/seanelvidge/England-football-results/{args.commit}/League_Results.csv"
    with (args.csv.open("rb") if args.csv else urlopen(url, timeout=60)) as source:
        index = index_csv(source, args.commit)
    output = Path(__file__).resolve().parents[2] / "data" / "english-league-index.json"
    output.write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8")
