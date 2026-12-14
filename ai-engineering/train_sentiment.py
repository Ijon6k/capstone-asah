"""
train_sentiment.py - Model tambahan: klasifikasi sentimen ulasan servis (positif / negatif).

Side Quest Gen AI: "Melatih model tambahan yang melengkapi solusi, misalnya klasifikasi
sentimen ulasan pelanggan dengan minimal 2 kelas".

PENTING (keterbatasan): data = kalimat sintetis tulisan tangan tim AE
(ai-engineering/data/build_sentiment_dataset.py), BUKAN ulasan pelanggan Codeva yang asli.

Alur: bandingkan 4 konfigurasi (LR/SVM x word/char) lewat 5-fold CV pada data train ->
pilih macro-F1 CV tertinggi -> fit + kalibrasi sigmoid pada seluruh train -> uji SEKALI pada
data test -> simpan models/sentiment_classifier.joblib.

    python ai-engineering/train_sentiment.py
"""
import os
os.environ.setdefault("PYTHONWARNINGS", "ignore")
import argparse
import json
import platform
import sys
import warnings
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from train_intent import RANDOM_STATE, ROOT, build_pipeline, cv_score, folds  # noqa: E402

LABELS = ["negatif", "positif"]
CONFIGS = {
    "lr_word1-2": dict(clf="lr", features="word", ngram=(1, 2), C=10.0),
    "svm_word1-2": dict(clf="svm", features="word", ngram=(1, 2), C=1.0),
    "lr_char2-5": dict(clf="lr", features="char", ngram=(2, 5), C=10.0),
    "svm_char2-5": dict(clf="svm", features="char", ngram=(2, 5), C=1.0),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "ai-engineering/hasil"))
    ap.add_argument("--model-out", default=str(ROOT / "models/sentiment_classifier.joblib"))
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    flag = out / "sentiment_test_final.json"
    if flag.exists() and not a.force:
        sys.exit("DIBATALKAN: uji test sentimen sudah pernah dijalankan. Pakai --force jika sengaja.")

    tr = pd.read_csv(HERE / "data/sentiment_train.csv")
    te = pd.read_csv(HERE / "data/sentiment_test.csv")
    X, y = tr["text"].to_numpy(), tr["label"].to_numpy()
    Xt, yt = te["text"].to_numpy(), te["label"].to_numpy()
    assert not ({t.lower() for t in X} & {t.lower() for t in Xt})
    print("Distribusi train:", dict(tr.label.value_counts()), "| test:", dict(te.label.value_counts()))

    fl = folds(X, y)
    rows = []
    for name, cfg in CONFIGS.items():
        r = cv_score(cfg, X, y, fl)
        rows.append({"config": name, "macro_f1_cv_mean": r["f1_mean"], "macro_f1_cv_std": r["f1_std"],
                     "accuracy_cv_mean": r["acc_mean"]})
        print(f"{name:12s} F1 CV = {r['f1_mean']:.4f} ± {r['f1_std']:.4f}")
    cmp_df = pd.DataFrame(rows).sort_values("macro_f1_cv_mean", ascending=False)
    cmp_df.to_csv(out / "sentiment_model_comparison.csv", index=False)
    best_name = cmp_df.iloc[0]["config"]
    best_cfg = CONFIGS[best_name]
    print("Terpilih:", best_name)

    warnings.simplefilter("ignore")
    final = CalibratedClassifierCV(estimator=build_pipeline(**best_cfg), method="sigmoid", cv=5,
                                   ensemble=False).fit(X, y)
    pt = final.predict(Xt)
    rep = classification_report(yt, pt, labels=LABELS, output_dict=True, zero_division=0)
    res = {
        "n_test": int(len(yt)), "accuracy": float(accuracy_score(yt, pt)),
        "macro_f1": float(f1_score(yt, pt, average="macro", labels=LABELS)),
        "per_class": {l: {k: float(rep[l][k]) for k in ("precision", "recall", "f1-score", "support")} for l in LABELS},
        "confusion_matrix_labels": LABELS,
        "confusion_matrix": confusion_matrix(yt, pt, labels=LABELS).tolist(),
        "salah_prediksi": [{"text": t, "true": p, "pred": q} for t, p, q in zip(Xt, yt, pt) if p != q],
        "catatan": "Data sintetis tulisan tangan; n test=40. Indikatif, bukan bukti performa pada ulasan nyata.",
    }
    flag.write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"TEST: acc={res['accuracy']:.4f} macroF1={res['macro_f1']:.4f} salah={len(res['salah_prediksi'])}")
    for w in res["salah_prediksi"]:
        print("  salah:", w)

    mp = Path(a.model_out)
    mp.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(final, mp, compress=3)
    meta = {"model_name": "sentiment_classifier", "model_version": "1.0.0-ae", "labels": LABELS,
            "config": best_name, "train_file": "sentiment_train.csv", "n_train": int(len(X)),
            "dataset_type": "synthetic_hand_written", "training_date": datetime.now().strftime("%Y-%m-%d"),
            "cv_macro_f1": float(cmp_df.iloc[0]["macro_f1_cv_mean"]),
            "test": {"macro_f1": res["macro_f1"], "accuracy": res["accuracy"], "n": res["n_test"]},
            "env": {"python": platform.python_version(), "scikit_learn": sklearn.__version__},
            "limitations": ["Data sintetis, bukan ulasan Codeva asli.", "Hanya positif/negatif, tanpa netral.",
                            "Ulasan campuran/sarkasme tidak ditangani dengan baik."],
            "artifact_filename": mp.name}
    (out / "sentiment_classifier.metadata.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Model disimpan:", mp, f"({mp.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
