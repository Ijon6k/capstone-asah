"""
evaluate_test.py - Tahap 4: evaluasi AKHIR model final pada data TEST (satu kali).

Model final (diputuskan dari hasil cross-validation; TIDAK diubah di script ini):
    config 'svm_char_A' = Varian A (semua tanda baca dibuang)
                          + TF-IDF char_wb (2-5) + LinearSVC (parameter bawaan)

Aturan yang ditanamkan di script:
- Model dilatih HANYA dari data train (semua baris train). Data test hanya dipakai
  untuk predict dan menghitung metrik. Tidak ada tuning, tidak ada training ulang.
- Konfigurasi dikunci di konstanta FINAL_*; tidak ada argumen untuk mengubahnya.
- Isi file train harus sama dengan data yang dipakai saat cross-validation (cek hash).
- Evaluasi test sebaiknya HANYA SEKALI. Jika folder hasil sudah berisi test_summary.csv,
  script menolak berjalan lagi kecuali memakai --force.
- Skor mentah/margin sengaja TIDAK disimpan, agar test tidak dipakai untuk mengatur
  ambang confidence. Keputusan confidence dibahas terpisah memakai data train.

Cara pakai (dari folder yang berisi preprocessing.py, pipelines.py, evaluate_test.py):
    python evaluate_test.py --train intent_v1.csv --test intent_test.csv
    (sesuaikan nama file train/test dengan nama file di komputermu)
"""
import argparse
import hashlib
import json
import platform
import sys
import warnings
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # agar import berjalan dari folder mana pun

import numpy as np
import pandas as pd
import sklearn
from sklearn.exceptions import ConvergenceWarning
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix,
                             f1_score, precision_recall_fscore_support)

from pipelines import RANDOM_STATE, build_pipeline
from preprocessing import preprocess_text

# ---- Konfigurasi final (dikunci) ----------------------------------------------------
FINAL_CONFIG_NAME = "svm_char_A"
FINAL_CLASSIFIER = "svm"
FINAL_FEATURES = "char"
FINAL_KEEP_QMARK = False                 # Varian A

# Hash isi file train yang dipakai pada run cross-validation (dari run_metadata.json).
CV_TRAIN_SHA256 = "4846a212870ad494d60720c622aa7c7ca9fdc83b059b9988efda60d97f0579e8"

LABELS = ["service_status", "service_information", "technician_availability",
          "complaint", "other"]
EXPECTED_TRAIN_ROWS = 481
EXPECTED_TEST_ROWS = 25
N_BOOT = 2000


# --------------------------------------------------------------------------- util
def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_csv(path, role):
    """Baca dan validasi satu file CSV (kolom text, intent). Tidak mengubah file."""
    path = Path(path)
    if not path.exists():
        sys.exit(f"File {role} tidak ditemukan: {path.resolve()}")
    df = pd.read_csv(path)
    if list(df.columns) != ["text", "intent"]:
        sys.exit(f"[{role}] kolom harus ['text', 'intent'], ditemukan: {list(df.columns)}")
    if df.isna().any().any() or (df["text"].astype(str).str.strip() == "").any():
        sys.exit(f"[{role}] ada nilai kosong. Periksa dulu file-nya.")
    unknown = set(df["intent"]) - set(LABELS)
    missing = set(LABELS) - set(df["intent"])
    if unknown or missing:
        sys.exit(f"[{role}] label tidak sesuai. Tidak dikenal: {sorted(unknown)}; hilang: {sorted(missing)}")
    return df


def wilson_interval(k, n, z=1.96):
    """Interval kepercayaan 95% (Wilson) untuk proporsi k/n."""
    p = k / n
    denom = 1 + z ** 2 / n
    centre = (p + z ** 2 / (2 * n)) / denom
    half = z * ((p * (1 - p) / n + z ** 2 / (4 * n ** 2)) ** 0.5) / denom
    return centre - half, centre + half


def stratified_bootstrap_macro_f1(y_true, y_pred, n_boot=N_BOOT, seed=0):
    """Interval 95% macro-F1 lewat bootstrap yang menjaga jumlah per kelas (5 per kelas)."""
    rng = np.random.default_rng(seed)
    y_true, y_pred = np.asarray(y_true), np.asarray(y_pred)
    by_class = [np.where(y_true == lab)[0] for lab in LABELS]
    scores = []
    for _ in range(n_boot):
        idx = np.concatenate([rng.choice(ix, size=len(ix), replace=True) for ix in by_class])
        scores.append(f1_score(y_true[idx], y_pred[idx], labels=LABELS,
                               average="macro", zero_division=0))
    lo, hi = np.percentile(scores, [2.5, 97.5])
    return float(lo), float(hi)


def save_confusion_png(cm, path):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib tidak terpasang -> gambar confusion matrix dilewati (CSV tetap tersimpan).")
        return
    n = len(LABELS)
    fig, ax = plt.subplots(figsize=(7, 6))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(n)); ax.set_yticks(range(n))
    ax.set_xticklabels(LABELS, rotation=45, ha="right"); ax.set_yticklabels(LABELS)
    ax.set_xlabel("Prediksi"); ax.set_ylabel("Label sebenarnya")
    ax.set_title(f"{FINAL_CONFIG_NAME} pada test set (n={int(cm.sum())})")
    for i in range(n):
        for j in range(n):
            ax.text(j, i, int(cm[i, j]), ha="center", va="center",
                    color="white" if cm[i, j] > cm.max() / 2 else "black")
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


# -------------------------------------------------------------------------- main
def main():
    parser = argparse.ArgumentParser(description=f"Evaluasi akhir {FINAL_CONFIG_NAME} pada test set")
    parser.add_argument("--train", default="intent_dataset_v1_simple.csv", help="CSV data TRAIN")
    parser.add_argument("--test", default="intent_test.csv", help="CSV data TEST")
    parser.add_argument("--out", default="test_results", help="folder output")
    parser.add_argument("--save-model", action="store_true",
                        help="simpan model (dilatih dari data train saja) sebagai .joblib")
    parser.add_argument("--force", action="store_true",
                        help="izinkan menjalankan ulang walau hasil sebelumnya sudah ada")
    args, _ = parser.parse_known_args()   # aman dijalankan juga dari Colab/Jupyter

    out = Path(args.out)
    if (out / "test_summary.csv").exists() and not args.force:
        sys.exit("DIBATALKAN: test set sudah pernah dievaluasi (test_summary.csv sudah ada).\n"
                 "Mengulang evaluasi test sambil mengubah sesuatu berisiko menjadi tuning terselubung.\n"
                 "Jika memang hanya mengulang run yang sama, jalankan dengan --force.")

    if Path(args.train).name.lower() == "intent_test.csv":
        sys.exit("DIBATALKAN: --train tidak boleh berisi file test.")

    train = load_csv(args.train, "train")
    test = load_csv(args.test, "test")
    train_sha, test_sha = sha256(args.train), sha256(args.test)

    if train_sha == test_sha:
        sys.exit("DIBATALKAN: file train dan test identik. Periksa argumen --train dan --test.")
    if train_sha != CV_TRAIN_SHA256:
        sys.exit("DIBATALKAN: isi file train BERBEDA dari data yang dipakai pada cross-validation.\n"
                 f"  hash saat CV : {CV_TRAIN_SHA256}\n  hash file ini: {train_sha}\n"
                 "Pastikan --train menunjuk ke intent_dataset_v1_simple.csv yang asli (nama boleh berbeda).")

    print(f"Train : {args.train} ({len(train)} baris) | hash sama dengan data CV: YA")
    print(f"Test  : {args.test} ({len(test)} baris) | label: {test['intent'].value_counts().to_dict()}")
    if len(train) != EXPECTED_TRAIN_ROWS:
        print(f"PERINGATAN: baris train {len(train)}, diharapkan {EXPECTED_TRAIN_ROWS}.")
    if len(test) != EXPECTED_TEST_ROWS or set(test["intent"].value_counts()) != {5}:
        print(f"PERINGATAN: test diharapkan {EXPECTED_TEST_ROWS} baris dengan 5 per label.")
    print(f"scikit-learn {sklearn.__version__} | pandas {pd.__version__} | numpy {np.__version__}")

    # Pemeriksaan kebocoran (hanya informasi, tidak mengubah apa pun)
    raw_overlap = len(set(test["text"]) & set(train["text"]))
    train_clean = set(train["text"].map(preprocess_text))
    prep_overlap = int(test["text"].map(preprocess_text).isin(train_clean).sum())
    print(f"Teks test yang sama persis dengan train: {raw_overlap} (mentah), {prep_overlap} (setelah preprocessing)")

    # ---- Latih HANYA dari data train, lalu prediksi test -------------------------------
    pipe = build_pipeline(FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK)
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        pipe.fit(train["text"], train["intent"])
        pred = pipe.predict(test["text"])
    n_conv = sum(issubclass(w.category, ConvergenceWarning) for w in caught)
    other_warn = sorted({f"{w.category.__name__}: {w.message}" for w in caught
                         if not issubclass(w.category, ConvergenceWarning)})
    print(f"Model {FINAL_CONFIG_NAME} dilatih pada {len(train)} baris (train saja); "
          f"test dipakai hanya untuk predict. Convergence warning: {n_conv}\n")

    # ---- Metrik -------------------------------------------------------------------------
    y_true = test["intent"].to_numpy()
    n = len(y_true)
    k = int((y_true == pred).sum())
    p, r, f, _ = precision_recall_fscore_support(y_true, pred, labels=LABELS,
                                                 average="macro", zero_division=0)
    acc_lo, acc_hi = wilson_interval(k, n)
    f1_lo, f1_hi = stratified_bootstrap_macro_f1(y_true, pred)
    summary = pd.DataFrame([{
        "config": FINAL_CONFIG_NAME, "n_test": n, "n_correct": k,
        "accuracy": accuracy_score(y_true, pred),
        "accuracy_ci95_wilson_low": acc_lo, "accuracy_ci95_wilson_high": acc_hi,
        "macro_precision": p, "macro_recall": r, "macro_f1": f,
        "macro_f1_ci95_bootstrap_low": f1_lo, "macro_f1_ci95_bootstrap_high": f1_hi}])

    rep = classification_report(y_true, pred, labels=LABELS, output_dict=True, zero_division=0)
    per_class = pd.DataFrame([{"class": lab, "precision": rep[lab]["precision"],
                               "recall": rep[lab]["recall"], "f1": rep[lab]["f1-score"],
                               "support": int(rep[lab]["support"])} for lab in LABELS])

    cm = confusion_matrix(y_true, pred, labels=LABELS)       # baris = label sebenarnya
    cm_df = pd.DataFrame(cm, index=[f"true_{l}" for l in LABELS],
                         columns=[f"pred_{l}" for l in LABELS])

    preds = pd.DataFrame({"csv_row": np.arange(n) + 2,       # nomor baris di file test (header = baris 1)
                          "text": test["text"], "true": y_true, "pred": pred,
                          "correct": y_true == pred})

    # ---- Simpan -------------------------------------------------------------------------
    out.mkdir(parents=True, exist_ok=True)
    fmt = dict(float_format="%.6f", encoding="utf-8")
    summary.to_csv(out / "test_summary.csv", index=False, **fmt)
    per_class.to_csv(out / "test_per_class.csv", index=False, **fmt)
    cm_df.to_csv(out / "test_confusion_matrix.csv", encoding="utf-8")
    preds.to_csv(out / "test_predictions.csv", index=False, encoding="utf-8")
    save_confusion_png(cm, out / "test_confusion_matrix.png")
    if args.save_model:
        import joblib
        joblib.dump(pipe, out / f"model_{FINAL_CONFIG_NAME}.joblib")

    here = Path(__file__).resolve().parent
    meta = {
        "run_at": datetime.now().isoformat(timespec="seconds"),
        "python": platform.python_version(), "platform": platform.platform(),
        "scikit_learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
        "final_config": {"name": FINAL_CONFIG_NAME, "classifier": FINAL_CLASSIFIER,
                         "features": FINAL_FEATURES, "keep_question_mark": FINAL_KEEP_QMARK,
                         "random_state": RANDOM_STATE,
                         "classifier_params": pipe.named_steps["clf"].get_params(),
                         "tfidf_params": {"analyzer": pipe.named_steps["tfidf"].analyzer,
                                          "ngram_range": list(pipe.named_steps["tfidf"].ngram_range),
                                          "sublinear_tf": pipe.named_steps["tfidf"].sublinear_tf}},
        "train_file": str(args.train), "train_sha256": train_sha, "train_rows_used_for_fit": int(len(train)),
        "train_hash_matches_cv_run": True,
        "test_file": str(args.test), "test_sha256": test_sha, "test_rows": int(n),
        "test_class_counts": {k_: int(v) for k_, v in test["intent"].value_counts().items()},
        "overlap_test_in_train": {"raw_exact": raw_overlap, "after_preprocessing": prep_overlap},
        "convergence_warnings": n_conv, "other_warnings": other_warn,
        "bootstrap": {"type": "stratified (5 per kelas)", "n_boot": N_BOOT, "seed": 0},
        "script_sha256": {nm: sha256(here / nm) for nm in ("evaluate_test.py", "pipelines.py", "preprocessing.py")},
        "model_saved": bool(args.save_model),
    }
    (out / "test_metadata.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")

    # ---- Tampilkan ---------------------------------------------------------------------
    print(f"=== Hasil {FINAL_CONFIG_NAME} pada TEST SET (n={n}) ===")
    print(f"Accuracy        : {summary.accuracy[0]:.4f}  ({k}/{n} benar; 95% Wilson [{acc_lo:.3f}, {acc_hi:.3f}])")
    print(f"Macro-F1        : {f:.4f}  (95% bootstrap [{f1_lo:.3f}, {f1_hi:.3f}])")
    print(f"Macro-Precision : {p:.4f}")
    print(f"Macro-Recall    : {r:.4f}")
    print("\nPer kelas:")
    print(per_class.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    print("\nConfusion matrix (baris = sebenarnya, kolom = prediksi):")
    print(pd.DataFrame(cm, index=LABELS, columns=LABELS).to_string())
    wrong = preds[~preds["correct"]]
    print(f"\nKalimat yang salah ({len(wrong)}):")
    for _, row in wrong.iterrows():
        print(f"  baris {row['csv_row']}: {row['true']} -> {row['pred']} | {row['text']}")
    print(f"\nSelesai. Hasil tersimpan di: {out.resolve()}")
    print("Ingat: jangan mengubah konfigurasi atau data berdasarkan hasil test ini.")


if __name__ == "__main__":
    main()