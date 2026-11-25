"""Download and clean the public Indian used-car datasets (see carvypaar_ml/sources.py).

    python scripts/download_data.py                 # download via kagglehub, then clean
    python scripts/download_data.py --skip-download # only clean what is already in ml/data/raw

Public datasets usually download without a Kaggle account. If one asks for credentials,
create a token (https://www.kaggle.com/settings -> "Create New Token") and save it as
~/.kaggle/kaggle.json, or download the zip in a browser and unzip it into ml/data/raw/.

Writes ml/data/processed/kaggle.csv: every source restated in today's terms (same car
age, prices moved by the market drift measured across the datasets' collection years).
"""
from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

import pandas as pd

import _bootstrap  # noqa: F401

from carvypaar_ml.schema import KAGGLE_CSV, RAW_DIR
from carvypaar_ml.sources import SOURCES, estimate_annual_drift, load_all, to_current_terms


def download() -> None:
    try:
        import kagglehub  # optional dependency
    except ImportError:
        print("kagglehub isn't installed (pip install kagglehub).", file=sys.stderr)
        return
    for dataset in sorted({s.dataset for s in SOURCES}):
        target = RAW_DIR / dataset.split("/")[1]
        if target.exists() and any(target.glob("*.csv")):
            continue
        print(f"Downloading {dataset}...")
        try:
            path = kagglehub.dataset_download(dataset)
        except Exception as exc:  # noqa: BLE001 - auth/network errors vary by version
            print(f"  failed: {exc}", file=sys.stderr)
            continue
        target.mkdir(parents=True, exist_ok=True)
        for csv in Path(path).rglob("*.csv"):
            shutil.copy2(csv, target / csv.name)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skip-download", action="store_true", help="Only use files already in ml/data/raw")
    args = parser.parse_args()

    if not args.skip_download:
        download()
    frames = load_all(RAW_DIR)
    if not frames:
        print(f"No datasets found in {RAW_DIR}. See the instructions at the top of this script.", file=sys.stderr)
        return 1
    for key, df in frames.items():
        print(f"  {key:<11} {len(df):>6,} rows (collected {int(df['data_year'].iat[0])})")
    combined = pd.concat([df.assign(source=key) for key, df in frames.items()], ignore_index=True)
    drift = estimate_annual_drift(combined)
    print(f"Measured market drift: {drift:+.1%} per year for the same car")
    out = to_current_terms(combined, drift)
    KAGGLE_CSV.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(KAGGLE_CSV, index=False)
    print(f"Wrote {len(out):,} rows -> {KAGGLE_CSV}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
