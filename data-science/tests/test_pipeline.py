"""Pengujian unit mandiri pipeline data science tanpa dependensi framework berat.

ponytail: assert murni Python standar (csv, json, re) dengan uji sklearn kondisional.
"""

from pathlib import Path
import sys
import csv
import json

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from src.preprocessing.text_cleaner import clean_indonesian_text


def test_text_cleaner():
    raw = "Halo sy mau benerin laptop yg kmrn mati total"
    cleaned = clean_indonesian_text(raw)
    assert "saya" in cleaned
    assert "perbaiki" in cleaned
    assert "kemarin" in cleaned
    assert clean_indonesian_text("0") == "0"
    print("test_text_cleaner: PASSED")


def test_benchmark_dataset_integrity():
    dataset_path = BASE_DIR / "datasets" / "processed" / "intent_benchmark_dataset.csv"
    assert dataset_path.exists(), f"Dataset benchmark harus ada di {dataset_path}"

    with open(dataset_path, mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    assert len(rows) >= 30, f"Jumlah data {len(rows)} kurang dari batas minimal 30"
    intents = {row["intent"] for row in rows}
    expected_intents = {
        "INFO_SERVICE",
        "TRACKING",
        "COMPLAINT",
        "HUMAN_HANDOFF",
        "GENERAL_FAQ",
        "OUT_OF_SCOPE",
    }
    assert intents == expected_intents, f"Intents {intents} tidak cocok dengan target {expected_intents}"
    print("test_benchmark_dataset_integrity: PASSED")


def test_notebooks_structure():
    notebooks_dir = BASE_DIR / "notebooks"
    expected_notebooks = [
        "01_business_eda.ipynb",
        "02_intent_classification.ipynb",
        "03_service_duration_regression.ipynb",
        "04_service_demand_forecasting.ipynb",
        "05_sparepart_demand_forecasting.ipynb",
    ]
    for nb_name in expected_notebooks:
        nb_path = notebooks_dir / nb_name
        assert nb_path.exists(), f"Notebook {nb_name} harus ada di {notebooks_dir}"
        with open(nb_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            assert "cells" in data and len(data["cells"]) >= 4, f"Notebook {nb_name} struktur tidak valid"
            cell_types = {c["cell_type"] for c in data["cells"]}
            assert "markdown" in cell_types and "code" in cell_types, f"Notebook {nb_name} harus memiliki markdown & code cells"
    print("test_notebooks_structure: PASSED (5 notebook terverifikasi)")


def test_model_metadata_contracts():
    artifacts_dir = BASE_DIR / "artifacts"
    expected_contracts = [
        ("intent_classifier.metadata.json", "intent_classifier"),
        ("service_duration_model.metadata.json", "service_duration_model"),
        ("service_demand_model.metadata.json", "service_demand_model"),
        ("sparepart_demand_model.metadata.json", "sparepart_demand_model"),
    ]
    for filename, expected_model_name in expected_contracts:
        contract_path = artifacts_dir / filename
        assert contract_path.exists(), f"Kontrak {filename} harus ada di {artifacts_dir}"
        with open(contract_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
            assert meta["model_name"] == expected_model_name
            assert "version" in meta
            assert "status" in meta
            assert "limitations" in meta
            assert "feature_definitions" in meta
            if expected_model_name != "intent_classifier":
                assert meta["status"] == "UNCONFIGURED", f"Model {expected_model_name} harus UNCONFIGURED sesuai Section 10"
    print("test_model_metadata_contracts: PASSED (4 kontrak metadata terverifikasi)")


def test_sklearn_pipeline_if_available():
    try:
        import pandas as pd
        from src.training.trainer import train_intent_model
        from src.evaluation.metrics import evaluate_intent_model
        from src.inference.predictor import IntentPredictor

        dataset_path = BASE_DIR / "datasets" / "processed" / "intent_benchmark_dataset.csv"
        df = pd.read_csv(dataset_path)
        df["cleaned"] = df["text"].apply(clean_indonesian_text)
        pipeline = train_intent_model(df["cleaned"], df["intent"], model_type="linearsvc")
        metrics = evaluate_intent_model(pipeline, df["cleaned"], df["intent"])
        assert metrics["accuracy"] > 0.80

        predictor = IntentPredictor(pipeline=pipeline)
        res = predictor.predict("Mau cek nota SRV-2026-0042 dong")
        assert res["intent"] == "TRACKING"
        print("test_sklearn_pipeline: PASSED (Pandas/Sklearn terpasang)")
    except ImportError:
        print("test_sklearn_pipeline: SKIPPED (Pandas/Sklearn tidak terpasang di host - jalankan via Colab / venv)")


def test_synthetic_datasets_integrity():
    synth_dir = BASE_DIR / "datasets" / "synthetic"
    assert (synth_dir / "intent_synthetic.csv").exists()
    assert (synth_dir / "service_duration_synthetic.csv").exists()
    assert (synth_dir / "service_demand_synthetic.csv").exists()
    assert (synth_dir / "sparepart_demand_synthetic.csv").exists()
    assert (synth_dir / "README.md").exists()

    # 1. intent_synthetic.csv
    with open(synth_dir / "intent_synthetic.csv", mode="r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 600, f"Expected 600 intent rows, got {len(rows)}"
    assert len(set(r["text"] for r in rows)) == 600, "Duplicate intent text found"

    # 2. service_duration_synthetic.csv
    with open(synth_dir / "service_duration_synthetic.csv", mode="r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 1200, f"Expected 1200 duration rows, got {len(rows)}"
    assert "actual_duration_minutes" in rows[0]

    # 3. service_demand_synthetic.csv
    with open(synth_dir / "service_demand_synthetic.csv", mode="r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 3284, f"Expected 3284 demand rows, got {len(rows)}"
    assert "demand_count" in rows[0]

    # 4. sparepart_demand_synthetic.csv
    with open(synth_dir / "sparepart_demand_synthetic.csv", mode="r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 5747, f"Expected 5747 sparepart rows, got {len(rows)}"
    assert "units_demanded" in rows[0]

    print("test_synthetic_datasets_integrity: PASSED (4 synthetic datasets + README verified)")


def test_model_artifact_packages():
    import joblib
    import pandas as pd
    artifacts_dir = BASE_DIR / "artifacts"
    
    models = [
        ("intent_classifier", "intent_classifier.joblib"),
        ("service_duration", "service_duration_model.joblib"),
        ("service_demand", "service_demand_model.joblib"),
        ("sparepart_demand", "sparepart_demand_model.joblib"),
    ]
    
    for dir_name, joblib_name in models:
        model_dir = artifacts_dir / dir_name
        assert model_dir.exists(), f"Model directory {model_dir} must exist"
        
        joblib_path = model_dir / joblib_name
        assert joblib_path.exists(), f"Joblib artifact {joblib_path} must exist"
        assert (model_dir / "metadata.json").exists(), f"metadata.json missing in {model_dir}"
        assert (model_dir / "evaluation.json").exists(), f"evaluation.json missing in {model_dir}"
        assert (model_dir / "README.md").exists(), f"README.md missing in {model_dir}"
        
        # Reload test
        pipe = joblib.load(joblib_path)
        assert hasattr(pipe, "predict"), f"Pipeline in {joblib_path} must have predict method"

    print("test_model_artifact_packages: PASSED (4 complete model packages verified & reloaded)")


if __name__ == "__main__":
    test_text_cleaner()
    test_benchmark_dataset_integrity()
    test_synthetic_datasets_integrity()
    test_notebooks_structure()
    test_model_metadata_contracts()
    test_sklearn_pipeline_if_available()
    test_model_artifact_packages()
    print("Semua tes assert verifikasi lokal berhasil.")
