"""ML pipeline tests: schema cleaning, Kaggle mapping, synthetic data, training, persistence."""
import joblib
import numpy as np
import pandas as pd
import pytest

from carvypaar_ml import modeling, names, sources
from carvypaar_ml.schema import COLUMNS, FEATURES, normalise_frame, normalise_text
from carvypaar_ml.synthetic import generate, market_price


@pytest.fixture(scope="module")
def synthetic() -> pd.DataFrame:
    return normalise_frame(generate(3_000, seed=1))


@pytest.fixture(scope="module")
def trained(synthetic):
    return modeling.train(synthetic, sources={"synthetic": len(synthetic)}, seed=1)


def test_normalise_text():
    assert normalise_text("  Maruti   SUZUKI ") == "maruti suzuki"
    assert normalise_text(None) == "unknown"
    assert normalise_text(float("nan")) == "unknown"


def test_normalise_frame_drops_bad_rows():
    df = pd.DataFrame([
        {"make": "BMW", "model": "X5", "year": 2020, "mileage": 30000, "fuel_type": "Diesel", "transmission": "automatic",
         "body_type": "suv", "condition": "good", "location": "Pune", "price": 6_000_000},
        {"make": "BMW", "model": "X5", "year": 1950, "mileage": 30000, "fuel_type": "diesel", "transmission": "automatic",
         "body_type": "suv", "condition": "good", "location": "Pune", "price": 6_000_000},  # too old
        {"make": "BMW", "model": "X5", "year": 2020, "mileage": -5, "fuel_type": "diesel", "transmission": "automatic",
         "body_type": "suv", "condition": "good", "location": "Pune", "price": 6_000_000},  # negative km
        {"make": "BMW", "model": "X5", "year": 2020, "mileage": 30000, "fuel_type": "diesel", "transmission": "automatic",
         "body_type": "suv", "condition": "good", "location": "Pune", "price": "n/a"},  # bad price
    ])
    out = normalise_frame(df)
    assert len(out) == 1 and out.loc[0, "fuel_type"] == "diesel" and out.loc[0, "make"] == "bmw"
    with pytest.raises(ValueError):
        normalise_frame(df.drop(columns=["price"]))


def test_synthetic_data_is_plausible(synthetic):
    assert list(synthetic.columns) == COLUMNS
    assert len(synthetic) > 2_900
    # Depreciation: older cars of the same model are cheaper on average.
    swift = synthetic[synthetic["model"] == "swift"]
    assert swift[swift["year"] >= swift["year"].max() - 1]["price"].median() > swift[swift["year"] <= swift["year"].max() - 8]["price"].median()
    # Market model sanity: more km or worse condition -> lower price.
    base = dict(new_price=1_000_000, retention=0.9, age=5, fuel="petrol", automatic=False, city="Pune")
    assert market_price(mileage=40_000, condition="good", **base) > market_price(mileage=140_000, condition="good", **base)
    assert market_price(mileage=50_000, condition="excellent", **base) > market_price(mileage=50_000, condition="fair", **base)


def test_canonical_names():
    assert names.canonical_make("Maruti") == names.canonical_make("Maruti Suzuki") == "marutisuzuki"
    assert names.canonical_make("Mercedes-Benz") == "mercedesbenz"
    for text in ["Swift Dzire VDI", "Dzire LXI", "swift-dzire"]:
        assert names.canonical_model("marutisuzuki", text) == "dzire"
    # The old first-word rule merged these; now they're distinct.
    assert names.canonical_model("hyundai", "Grand i10 Nios Sportz") == "grandi10nios"
    assert names.canonical_model("hyundai", "Grand i10 Magna") == "grandi10"
    assert names.canonical_model("marutisuzuki", "Grand Vitara Alpha") == "grandvitara"
    assert names.canonical_model("mahindra", "XUV 700 AX7") == names.canonical_model("mahindra", "XUV700") == "xuv700"
    assert names.canonical_model("mahindra", "Scorpio N Z8") == "scorpion"
    assert names.canonical_model("mahindra", "Scorpio S11") == "scorpio"
    assert names.canonical_model("hyundai", "NEW SANTRO") == "santro"
    assert names.canonical_model("hyundai", "Grand") == "grandi10"  # short form some datasets use
    assert names.canonical_model("bmw", "3 Series 320d") == "3series"
    assert names.canonical_model("x", None) == "unknown"
    # Canonical keys are stable when cleaned again (normalise_frame re-applies the rules).
    for model in ["dzire", "grandi10nios", "xuv700", "wagonr", "3series"]:
        assert names.canonical_model("anything", model) == model


def test_sources_map_schema_and_keep_age():
    raw = pd.DataFrame({
        "name": ["Maruti Swift Dzire VDI", "Land Rover Discovery Sport TD4", "Hyundai Creta 1.6", "Tata Nano Std",
                 "Honda City", "Maruti Alto LX"],
        "year": [2014, 2017, 2018, 2012, 2018, 2007],
        "selling_price": [450000, 3500000, 1100000, 60000, 900000, 70000],
        "km_driven": [145500, 40000, 30000, 70000, 25000, 120000],
        "fuel": ["Diesel", "Diesel", "Petrol", "Petrol", "Electric-ish", "Petrol"],
        "seller_type": ["Individual"] * 6,
        "transmission": ["Manual", "Automatic", "Manual", "Manual", "Manual", "Manual"],
        "owner": ["First Owner", "Second Owner", "First Owner", "Third Owner", "First Owner", "Fourth & Above Owner"],
    })
    out = sources.load_cardekho20(raw)
    assert len(out) == 6 and set(out["data_year"]) == {2020}
    dzire = out[out["model"] == "dzire"].iloc[0]
    assert dzire["make"] == "marutisuzuki" and dzire["body_type"] == "sedan" and dzire["location"] == "unknown"
    assert out[out["model"] == "discoverysport"].iloc[0]["make"] == "landrover"
    assert out[out["make"] == "honda"].iloc[0]["fuel_type"] == "electric"  # "Electric-ish" contains electric
    # Condition from ownership and age at collection: 8-year-old third owner "fair", 13-year-old fourth "poor".
    assert out[out["model"] == "nano"].iloc[0]["condition"] == "fair"
    assert out[out["model"] == "alto"].iloc[0]["condition"] == "poor"

    newer = out.assign(data_year=2024)
    both = pd.concat([out, newer], ignore_index=True)
    today = sources.to_current_terms(both, annual_drift=0.05, reference_year=2026)
    old_row, new_row = today.iloc[0], today.iloc[len(out)]
    assert old_row["year"] == 2014 + 6 and new_row["year"] == 2014 + 2  # same age in today's terms
    # Prices move with the drift only up to the newest collection year (2024), not to 2026.
    assert old_row["price"] == pytest.approx(450000 * 1.05 ** 4, rel=0.01)
    assert new_row["price"] == pytest.approx(450000, rel=0.01)


def test_drift_is_measured_from_the_data():
    rng = np.random.default_rng(0)
    rows = []
    for data_year, level in ((2020, 1.0), (2024, 1.10 ** 4)):  # same cars, 10%/yr dearer in 2024
        for _ in range(1500):
            age = int(rng.integers(1, 10))
            model = rng.choice(["swift", "creta", "city"])
            base = {"swift": 6e5, "creta": 1.2e6, "city": 9e5}[model]
            rows.append({"make": "x", "model": model, "fuel_type": "petrol", "transmission": "manual",
                         "year": data_year - age, "mileage": age * 10_000, "data_year": data_year,
                         "price": base * 0.88 ** age * level * rng.lognormal(0, 0.05)})
    drift = sources.estimate_annual_drift(pd.DataFrame(rows))
    assert 0.07 < drift < 0.13


def test_training_beats_baseline_and_interval_is_calibrated(trained):
    bundle, meta = trained
    m = meta["metrics"]
    # Small (3k-row) training set: raw-price R² is dominated by a few rare luxury cars,
    # so judge typical accuracy on the log scale. (The full 25k-row run reaches R² ≈ 0.985.)
    assert m["r2_log"] > 0.95
    assert m["mape"] < 0.15
    assert m["mae"] < m["baseline_mae"] / 2
    assert 0.7 <= m["interval_coverage"] <= 0.9  # ~80% after conformal calibration
    assert set(bundle) == {"model", "lower", "upper", "meta"}
    assert set(meta["baseline"]) == set(FEATURES)
    assert "swift" in meta["known_values"]["model"]


def test_bundle_roundtrip_and_prediction(trained, tmp_path):
    bundle, meta = trained
    path, metrics_path = tmp_path / "m.joblib", tmp_path / "m.json"
    modeling.save(bundle, path, metrics_path)
    loaded = joblib.load(path)
    row = pd.DataFrame([{"make": "hyundai", "model": "creta", "year": 2022, "mileage": 30000, "fuel_type": "diesel",
                         "transmission": "automatic", "body_type": "suv", "condition": "excellent", "location": "pune"}])
    pred, lo, hi = modeling.predict_interval(loaded, row, meta["interval_adjust_log"])
    assert lo[0] <= pred[0] <= hi[0]
    assert 700_000 < pred[0] < 2_500_000
    # Unknown categories don't crash (treated as missing).
    odd = row.assign(make="zzz", model="yyy", location="atlantis")
    assert np.isfinite(loaded["model"].predict(odd)).all()
    assert "known_values" not in metrics_path.read_text()
    assert loaded["meta"]["names"]["scheme"] == names.NAME_SCHEME  # the API reads these rules
