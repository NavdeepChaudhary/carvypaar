"""Public Indian used-car datasets -> the training schema.

Every loader returns COLUMNS plus `data_year`, the year the listings were collected.
`to_current_terms` then restates each row in today's terms: the car keeps its age
(a 3-year-old car in 2021 data counts as a 3-year-old car today) and its price moves by
the market drift measured from the data itself (`estimate_annual_drift`).

| key        | Kaggle dataset                              | file                    | rows   | collected |
|------------|---------------------------------------------|-------------------------|--------|-----------|
| cardekho20 | nehalbirla/vehicle-dataset-from-cardekho    | Car details v3.csv (+ "CAR DETAILS FROM CAR DEKHO.csv") | ~12k | 2020 |
| cardekho22 | nehalbirla/vehicle-dataset-from-cardekho    | car details v4.csv      | ~2k    | 2022 (has city) |
| cardekho21 | manishkr1754/cardekho-used-car-data         | cardekho_dataset.csv    | ~15k   | 2021 |
| preowned24 | mrmars1010/cars-india-pre-owned             | pre-owned cars.csv      | ~2.8k  | 2024 |

None of them has body type, and only cardekho22 has a city: body type comes from the
model (names.BODY_BY_MODEL) and city is "unknown" otherwise. Condition is inferred
from ownership history (when known) and age.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd

from . import names
from .schema import COLUMNS, UNKNOWN, normalise_frame

TWO_WORD_MAKES = {"landrover", "rollsroyce", "ashokleyland", "marutisuzuki", "mgmotor", "mercedesbenz"}


# ------------------------------------------------------------------ field helpers
def _fuel(value: object) -> str:
    v = str(value).lower()
    for fuel in ("electric", "hybrid", "cng", "lpg", "diesel", "petrol"):
        if fuel in v:
            return fuel
    return UNKNOWN


def _transmission(value: object) -> str:
    v = str(value).lower()
    if any(t in v for t in ("auto", "amt", "cvt", "dct", "dsg")):
        return "automatic"
    return "manual" if "manual" in v else UNKNOWN


def _owner_rank(value: object) -> int | None:
    """'First Owner' / '1st owner' / 'Second' / 2 -> 1, 1, 2, 2. Unknown -> None."""
    v = str(value).lower().strip()
    if "test drive" in v or "unregistered" in v:
        return 0
    for rank, words in ((1, ("first", "1st")), (2, ("second", "2nd")), (3, ("third", "3rd")),
                        (4, ("fourth", "4th", "above"))):
        if any(v.startswith(w) for w in words):
            return rank
    try:
        return int(float(v)) + 1  # numeric "number of previous owners"
    except ValueError:
        return None


def condition(owner_rank: int | None, age: float) -> str:
    age = 10 if pd.isna(age) else age
    if owner_rank == 0:
        return "excellent"
    if owner_rank is None:  # ownership unknown: by age only
        return "excellent" if age <= 2 else "good" if age <= 7 else "fair" if age <= 12 else "poor"
    if owner_rank == 1:
        return "excellent" if age <= 3 else "good" if age <= 9 else "fair"
    if owner_rank == 2:
        return "good" if age <= 6 else "fair"
    return "fair" if age <= 10 else "poor"


def split_name(full_name: object) -> tuple[str, str]:
    """'Land Rover Discovery Sport TD4' -> ('landrover', 'Discovery Sport TD4')."""
    words = str(full_name).strip().split()
    if not words:
        return UNKNOWN, ""
    if len(words) > 1 and names.key(words[0] + words[1]) in TWO_WORD_MAKES:
        return names.canonical_make(words[0] + words[1]), " ".join(words[2:])
    return names.canonical_make(words[0]), " ".join(words[1:])


def _frame(make, model_text, year, mileage, fuel, transmission, owner_rank, location, price, data_year) -> pd.DataFrame:
    make = pd.Series(make).map(names.canonical_make).reset_index(drop=True)
    model = pd.Series([names.canonical_model(mk, md) for mk, md in zip(make, pd.Series(model_text))])
    year = pd.to_numeric(pd.Series(year), errors="coerce").reset_index(drop=True)
    owners = list(owner_rank) if owner_rank is not None else [None] * len(make)
    out = pd.DataFrame({
        "make": make,
        "model": model,
        "year": year,
        "mileage": pd.to_numeric(pd.Series(mileage), errors="coerce").reset_index(drop=True),
        "fuel_type": pd.Series(fuel).map(_fuel).reset_index(drop=True),
        "transmission": pd.Series(transmission).map(_transmission).reset_index(drop=True),
        "body_type": model.map(names.body_type),
        "condition": [condition(o, data_year - y) for o, y in zip(owners, year)],
        "location": pd.Series(location).reset_index(drop=True) if location is not None else UNKNOWN,
        "price": pd.to_numeric(pd.Series(price), errors="coerce").reset_index(drop=True),
    }, columns=COLUMNS)
    out = out[(out["fuel_type"] != UNKNOWN) & (out["transmission"] != UNKNOWN) & (out["model"] != UNKNOWN)]
    cleaned = normalise_frame(out)
    cleaned["data_year"] = data_year
    return cleaned


# ------------------------------------------------------------------ loaders
def load_cardekho20(raw: pd.DataFrame) -> pd.DataFrame:
    """name, year, selling_price, km_driven, fuel, transmission, owner (collected 2020)."""
    raw = raw.drop_duplicates(subset=["name", "year", "selling_price", "km_driven", "fuel", "transmission", "owner"])
    split = raw["name"].map(split_name)
    return _frame(split.str[0], split.str[1], raw["year"], raw["km_driven"], raw["fuel"], raw["transmission"],
                  raw["owner"].map(_owner_rank), None, raw["selling_price"], 2020)


def load_cardekho22(raw: pd.DataFrame) -> pd.DataFrame:
    """Make, Model, Price, Year, Kilometer, Fuel Type, Transmission, Location, Owner (collected 2022)."""
    return _frame(raw["Make"], raw["Model"], raw["Year"], raw["Kilometer"], raw["Fuel Type"], raw["Transmission"],
                  raw["Owner"].map(_owner_rank), raw["Location"], raw["Price"], 2022)


def load_cardekho21(raw: pd.DataFrame) -> pd.DataFrame:
    """brand, model, vehicle_age, km_driven, fuel_type, transmission_type, selling_price (collected 2021)."""
    return _frame(raw["brand"], raw["model"], 2021 - pd.to_numeric(raw["vehicle_age"], errors="coerce"),
                  raw["km_driven"], raw["fuel_type"], raw["transmission_type"], None, None, raw["selling_price"], 2021)


def load_preowned24(raw: pd.DataFrame) -> pd.DataFrame:
    """brand, model, make_year, km_driven, fuel_type, transmission, ownership, price (collected 2024)."""
    return _frame(raw["brand"], raw["model"], raw["make_year"], raw["km_driven"], raw["fuel_type"], raw["transmission"],
                  raw["ownership"].map(_owner_rank), None, raw["price"], 2024)


@dataclass(frozen=True)
class Source:
    key: str
    dataset: str
    files: tuple[str, ...]
    load: Callable[[pd.DataFrame], pd.DataFrame]


SOURCES = [
    Source("cardekho20", "nehalbirla/vehicle-dataset-from-cardekho",
           ("Car details v3.csv", "CAR DETAILS FROM CAR DEKHO.csv"), load_cardekho20),
    Source("cardekho22", "nehalbirla/vehicle-dataset-from-cardekho", ("car details v4.csv",), load_cardekho22),
    Source("cardekho21", "manishkr1754/cardekho-used-car-data", ("cardekho_dataset.csv",), load_cardekho21),
    Source("preowned24", "mrmars1010/cars-india-pre-owned", ("pre-owned cars.csv",), load_preowned24),
]


def load_all(raw_dir: Path) -> dict[str, pd.DataFrame]:
    """Every source whose files are somewhere under raw_dir, cleaned (with data_year)."""
    out: dict[str, pd.DataFrame] = {}
    for src in SOURCES:
        frames = [pd.read_csv(p) for name in src.files for p in sorted(raw_dir.rglob(name))[:1]]
        if frames:
            df = src.load(pd.concat(frames, ignore_index=True))
            if len(df):
                out[src.key] = df
    return out


# ------------------------------------------------------------------ market drift
def estimate_annual_drift(df: pd.DataFrame, seed: int = 42) -> float:
    """Average yearly change in price for the *same* car (make, model, fuel, gearbox, age,
    km) between collection years, measured with a model that sees `data_year`.
    Clipped to 0..12%/yr; 5%/yr if the data spans a single year."""
    years = sorted(df["data_year"].unique())
    if len(years) < 2:
        return 0.05
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.preprocessing import OrdinalEncoder

    cats = ["make", "model", "fuel_type", "transmission"]
    X = pd.DataFrame(OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=np.nan, min_frequency=5)
                     .fit_transform(df[cats]), columns=cats)
    X["age"] = (df["data_year"] - df["year"]).to_numpy()
    X["mileage"] = df["mileage"].to_numpy()
    X["data_year"] = df["data_year"].to_numpy()
    model = HistGradientBoostingRegressor(categorical_features=[True] * 4 + [False] * 3, max_iter=400,
                                          learning_rate=0.08, random_state=seed)
    model.fit(X, np.log(df["price"].to_numpy()))
    lo, hi = X.copy(), X.copy()
    lo["data_year"], hi["data_year"] = years[0], years[-1]
    per_year = float(np.mean(model.predict(hi) - model.predict(lo))) / (years[-1] - years[0])
    return float(np.clip(np.expm1(per_year), 0.0, 0.12))


def to_current_terms(df: pd.DataFrame, annual_drift: float, reference_year: int | None = None) -> pd.DataFrame:
    """Same age: year += (ref - data_year). Prices move by the measured drift only up to the
    newest collection year: we don't extrapolate a trend past the data (after 2024 Indian
    used-car prices flattened, and the Sept 2025 GST cut made new cars cheaper).
    Rows must already be clean (loaders return them so); extra columns are kept."""
    ref = reference_year or date.today().year
    gap = (ref - df["data_year"]).clip(lower=0)
    price_gap = (min(ref, int(df["data_year"].max())) - df["data_year"]).clip(lower=0)
    out = df.copy()
    out["year"] = (out["year"] + gap).astype(int)
    out["price"] = ((out["price"] * (1 + annual_drift) ** price_gap) / 1_000).round() * 1_000
    return out.reset_index(drop=True)
