"""
run_cv.py - Evaluasi 5-fold Stratified Cross-Validation untuk 8 konfigurasi
intent classification Codeva ServiceHub.

8 konfigurasi = 2 classifier (lr, svm) x 2 fitur (word, char) x 2 varian
preprocessing (A = tanpa tanda tanya, B = '?' menjadi token 'tandatanya').

PENTING
- Hanya membaca data TRAINING (intent_v1.csv). File test ditolak.
- Tidak mengubah file dataset. Semua hasil ditulis ke folder output (default: cv_results/).
- Preprocessing + TF-IDF + classifier berada dalam satu Pipeline yang DIBUAT ULANG
  dan DI-FIT ULANG di setiap fold, sehingga tidak ada kebocoran dari data validasi.
- Semua konfigurasi memakai pembagian fold yang SAMA (dibuat sekali).

Cara pakai (jalankan dari folder yang berisi preprocessing.py, pipelines.py, run_cv.py):
    python run_cv.py
    python run_cv.py --data path/ke/intent_v1.csv --out cv_results
"""
import argparse
import hashlib
import itertools
import json
import platform
import sys
import time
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
from sklearn.model_selection import StratifiedKFold

from pipelines import RANDOM_STATE, build_pipeline

LABELS = ["service_status", "service_information", "technician_availability",
          "complaint", "other"]
N_SPLITS = 5
CLASSIFIERS = ["lr", "svm"]
FEATURES = ["word", "char"]
VARIANTS = {"A": False, "B": True}      # nilai = keep_question_mark
FORBIDDEN_FILENAMES = {"intent_test.csv"}
DELTA_THRESHOLD = 0.02                  # kriteria (b) yang disepakati: 2 poin macro-F1
EXPECTED_ROWS = 481                     # jumlah baris train yang dilaporkan di audit


# --------------------------------------------------------------------------- data
def load_data(path):
    """Baca dan validasi data TRAINING. Tidak mengubah file."""
    path = Path(path)
    if path.name.lower() in FORBIDDEN_FILENAMES:
        sys.exit("DIBATALKAN: file test tidak boleh dipakai pada tahap cross-validation. "
                 "Gunakan intent_v1.csv.")
    if not path.exists():
        sys.exit(f"File tidak ditemukan: {path.resolve()}")
    df = pd.read_csv(path)
    if list(df.columns) != ["text", "intent"]:
        sys.exit(f"Kolom harus ['text', 'intent'], ditemukan: {list(df.columns)}")
    if df.isna().any().any() or (df["text"].astype(str).str.strip() == "").any():
        sys.exit("Ada nilai kosong pada data. Periksa dulu file-nya.")
    unknown = set(df["intent"]) - set(LABELS)
    missing = set(LABELS) - set(df["intent"])
    if unknown or missing:
        sys.exit(f"Label tidak sesuai. Tidak dikenal: {sorted(unknown)}; hilang: {sorted(missing)}")
    return df


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


# ------------------------------------------------------------------------ metrik
def macro_scores(y_true, y_pred):
    p, r, f, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=LABELS, average="macro", zero_division=0)
    return {"accuracy": accuracy_score(y_true, y_pred),
            "macro_precision": p, "macro_recall": r, "macro_f1": f}


# --------------------------------------------------------------------- eksperimen
def run_experiments(X, y):
    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    folds = list(skf.split(X, y))   # dibuat SEKALI -> semua konfigurasi memakai fold yang sama
    fold_rows, oof_rows, warning_notes = [], [], {}

    for clf, feat, var in itertools.product(CLASSIFIERS, FEATURES, VARIANTS):
        config = f"{clf}_{feat}_{var}"
        warning_notes[config] = set()
        print(f"[{config}] fold: ", end="", flush=True)

        for fold_no, (tr_idx, va_idx) in enumerate(folds, start=1):
            X_tr, y_tr = X.iloc[tr_idx], y.iloc[tr_idx]
            X_va, y_va = X.iloc[va_idx], y.iloc[va_idx]

            pipe = build_pipeline(clf, feat, VARIANTS[var])   # pipeline baru, belum di-fit
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                t0 = time.perf_counter()
                pipe.fit(X_tr, y_tr)        # preprocessing + TF-IDF + classifier: HANYA data latih fold ini
                fit_s = time.perf_counter() - t0
                t0 = time.perf_counter()
                pred = pipe.predict(X_va)   # data validasi hanya di-transform, tidak pernah di-fit
                pred_s = time.perf_counter() - t0
                # Uji ketahanan: teks validasi dengan '?' dibuang (meniru pelanggan yang lupa '?')
                pred_noq = pipe.predict(X_va.str.replace("?", " ", regex=False))
            n_conv = sum(issubclass(w.category, ConvergenceWarning) for w in caught)
            for w in caught:
                if not issubclass(w.category, ConvergenceWarning):
                    warning_notes[config].add(f"{w.category.__name__}: {w.message}")

            row = {"config": config, "classifier": clf, "features": feat, "variant": var,
                   "fold": fold_no, "n_train": len(tr_idx), "n_val": len(va_idx)}
            row.update(macro_scores(y_va, pred))
            f1_cls = f1_score(y_va, pred, labels=LABELS, average=None, zero_division=0)
            row.update({f"f1_{lab}": v for lab, v in zip(LABELS, f1_cls)})
            noq = macro_scores(y_va, pred_noq)
            row.update({"noqmark_accuracy": noq["accuracy"], "noqmark_macro_f1": noq["macro_f1"],
                        "fit_seconds": fit_s, "predict_seconds": pred_s,
                        "convergence_warnings": n_conv})
            fold_rows.append(row)

            for i, text, yt, yp, yq in zip(va_idx, X_va, y_va, pred, pred_noq):
                oof_rows.append({"config": config, "fold": fold_no,
                                 "csv_row": int(i) + 2,   # nomor baris di file CSV (header = baris 1)
                                 "text": text, "true": yt, "pred": yp,
                                 "pred_noqmark": yq, "correct": bool(yt == yp)})
            print(fold_no, end=" ", flush=True)
        print("selesai")

    return pd.DataFrame(fold_rows), pd.DataFrame(oof_rows), warning_notes


# ----------------------------------------------------------------------- ringkasan
def build_summary(df_fold, df_oof):
    g = df_fold.groupby("config", sort=False)
    info = g[["classifier", "features", "variant"]].first()
    cols = ["accuracy", "macro_precision", "macro_recall", "macro_f1",
            "noqmark_accuracy", "noqmark_macro_f1", "fit_seconds", "predict_seconds"]
    mean = g[cols].mean().add_suffix("_mean")
    std = g[cols].std().add_suffix("_std")          # simpangan baku sampel (ddof=1), 5 fold
    pooled = {}
    for config, gg in df_oof.groupby("config", sort=False):
        pooled[config] = {
            "oof_accuracy": accuracy_score(gg["true"], gg["pred"]),
            "oof_macro_f1": f1_score(gg["true"], gg["pred"], labels=LABELS,
                                     average="macro", zero_division=0)}
    pooled = pd.DataFrame.from_dict(pooled, orient="index")
    conv = g["convergence_warnings"].sum().rename("convergence_warnings_total")
    out = pd.concat([info, mean, std, pooled, conv], axis=1)
    order = ["classifier", "features", "variant",
             "accuracy_mean", "accuracy_std", "macro_precision_mean", "macro_precision_std",
             "macro_recall_mean", "macro_recall_std", "macro_f1_mean", "macro_f1_std",
             "oof_accuracy", "oof_macro_f1",
             "noqmark_accuracy_mean", "noqmark_macro_f1_mean", "noqmark_macro_f1_std",
             "fit_seconds_mean", "predict_seconds_mean", "convergence_warnings_total"]
    return out[order].rename_axis("config").reset_index()   # nama index hilang setelah concat


def build_per_class(df_oof):
    """Precision/recall/F1 per kelas dari seluruh prediksi out-of-fold (tiap sampel diprediksi 1x)."""
    rows = []
    for config, g in df_oof.groupby("config", sort=False):
        rep = classification_report(g["true"], g["pred"], labels=LABELS,
                                    output_dict=True, zero_division=0)
        for lab in LABELS:
            rows.append({"config": config, "class": lab, "precision": rep[lab]["precision"],
                         "recall": rep[lab]["recall"], "f1": rep[lab]["f1-score"],
                         "support": int(rep[lab]["support"])})
    return pd.DataFrame(rows)


def build_confusions(df_oof):
    rows, mats = [], {}
    for config, g in df_oof.groupby("config", sort=False):
        cm = confusion_matrix(g["true"], g["pred"], labels=LABELS)   # baris = label sebenarnya
        mats[config] = cm
        for i, t in enumerate(LABELS):
            for j, p in enumerate(LABELS):
                rows.append({"config": config, "true": t, "pred": p, "count": int(cm[i, j])})
    return pd.DataFrame(rows), mats


def save_confusion_pngs(mats, folder):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib tidak terpasang -> gambar confusion matrix dilewati (CSV tetap tersimpan).")
        return
    folder.mkdir(parents=True, exist_ok=True)
    n = len(LABELS)
    for config, cm in mats.items():
        fig, ax = plt.subplots(figsize=(7, 6))
        ax.imshow(cm, cmap="Blues")
        ax.set_xticks(range(n)); ax.set_yticks(range(n))
        ax.set_xticklabels(LABELS, rotation=45, ha="right"); ax.set_yticklabels(LABELS)
        ax.set_xlabel("Prediksi"); ax.set_ylabel("Label sebenarnya")
        ax.set_title(f"{config} (out-of-fold, 5-fold CV)")
        for i in range(n):
            for j in range(n):
                ax.text(j, i, int(cm[i, j]), ha="center", va="center",
                        color="white" if cm[i, j] > cm.max() / 2 else "black")
        fig.tight_layout()
        fig.savefig(folder / f"cm_{config}.png", dpi=120)
        plt.close(fig)


def build_ab_comparison(df_fold, df_oof):
    """Perbandingan berpasangan Varian B - Varian A pada fold yang sama."""
    rows = []
    for clf, feat in itertools.product(CLASSIFIERS, FEATURES):
        a = df_fold[df_fold["config"] == f"{clf}_{feat}_A"].sort_values("fold")
        b = df_fold[df_fold["config"] == f"{clf}_{feat}_B"].sort_values("fold")
        delta = b["macro_f1"].to_numpy() - a["macro_f1"].to_numpy()
        a_oof = df_oof[df_oof["config"] == f"{clf}_{feat}_A"]
        row = {"classifier": clf, "features": feat,
               "macro_f1_A_mean": a["macro_f1"].mean(), "macro_f1_B_mean": b["macro_f1"].mean(),
               "delta_B_minus_A_mean": delta.mean(), "delta_std": delta.std(ddof=1),
               "folds_B_better": int((delta > 0).sum()), "folds_tie": int((delta == 0).sum())}
        row.update({f"delta_fold{k}": d for k, d in enumerate(delta, start=1)})
        row["B_macro_f1_without_qmark_mean"] = b["noqmark_macro_f1"].mean()
        row["B_drop_without_qmark"] = b["noqmark_macro_f1"].mean() - b["macro_f1"].mean()
        # Pemeriksaan kebenaran kode: Varian A tidak boleh berubah saat '?' dibuang.
        row["A_unchanged_without_qmark"] = bool((a_oof["pred"] == a_oof["pred_noqmark"]).all())
        rows.append(row)
    return pd.DataFrame(rows)


def print_decision_criteria(ab):
    """Memeriksa angka terhadap aturan yang disepakati. BUKAN keputusan akhir."""
    all_better = bool((ab["delta_B_minus_A_mean"] > 0).all())
    mean_delta = float(ab["delta_B_minus_A_mean"].mean())
    print("\n=== Pemeriksaan aturan keputusan Varian A vs B (hanya angka, bukan keputusan akhir) ===")
    print(f"(a) B lebih baik di keempat baris (rata-rata delta > 0): {'YA' if all_better else 'TIDAK'}")
    print(f"(b) rata-rata delta macro-F1 (B - A) = {mean_delta:+.4f}; ambang {DELTA_THRESHOLD:.2f} -> "
          f"{'terpenuhi' if mean_delta >= DELTA_THRESHOLD else 'tidak terpenuhi'}")
    print("(c) penurunan macro-F1 Varian B saat '?' dibuang (tidak ada ambang yang disepakati, "
          "didiskusikan setelah hasil dikirim):")
    for _, r in ab.iterrows():
        print(f"      {r['classifier']}_{r['features']}: {r['B_drop_without_qmark']:+.4f}")
    if not ab["A_unchanged_without_qmark"].all():
        print("PERINGATAN: prediksi Varian A berubah saat '?' dibuang. Seharusnya identik; "
              "kemungkinan ada bug. Sertakan pesan ini saat mengirim hasil.")


# ---------------------------------------------------------------------- metadata
def describe_config(clf, feat, var):
    pipe = build_pipeline(clf, feat, VARIANTS[var])
    t, c = pipe.named_steps["tfidf"], pipe.named_steps["clf"]
    return {"config": f"{clf}_{feat}_{var}", "keep_question_mark": VARIANTS[var],
            "tfidf": {"analyzer": t.analyzer, "ngram_range": list(t.ngram_range),
                      "sublinear_tf": t.sublinear_tf, "token_pattern": t.token_pattern},
            "classifier": type(c).__name__, "classifier_params": c.get_params()}


def write_metadata(out, df, data_path, warning_notes):
    here = Path(__file__).resolve().parent
    meta = {
        "run_at": datetime.now().isoformat(timespec="seconds"),
        "python": platform.python_version(), "platform": platform.platform(),
        "scikit_learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
        "data_file": str(Path(data_path)), "data_sha256": sha256(data_path),
        "n_rows": int(len(df)), "class_counts": {k: int(v) for k, v in df["intent"].value_counts().items()},
        "cv": {"splitter": "StratifiedKFold", "n_splits": N_SPLITS, "shuffle": True,
               "random_state": RANDOM_STATE},
        "labels_order": LABELS,
        "script_sha256": {n: sha256(here / n) for n in ("run_cv.py", "pipelines.py", "preprocessing.py")},
        "configs": [describe_config(c, f, v) for c, f, v in itertools.product(CLASSIFIERS, FEATURES, VARIANTS)],
        "other_warnings": {k: sorted(v) for k, v in warning_notes.items() if v},
    }
    (out / "run_metadata.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")


# -------------------------------------------------------------------------- main
def main():
    parser = argparse.ArgumentParser(description="5-fold Stratified CV untuk 8 konfigurasi intent classifier")
    parser.add_argument("--data", default="intent_v1.csv", help="CSV data TRAINING")
    parser.add_argument("--out", default="cv_results", help="folder output")
    args, _ = parser.parse_known_args()      # aman dijalankan juga dari Colab/Jupyter

    df = load_data(args.data)
    X, y = df["text"], df["intent"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    print(f"Data   : {args.data} ({len(df)} baris)")
    print(f"Label  : {df['intent'].value_counts().to_dict()}")
    if len(df) != EXPECTED_ROWS:
        print(f"PERINGATAN: jumlah baris {len(df)}, sedangkan audit sebelumnya mencatat {EXPECTED_ROWS}.")
    print(f"scikit-learn {sklearn.__version__} | pandas {pd.__version__} | numpy {np.__version__}\n")

    df_fold, df_oof, warning_notes = run_experiments(X, y)

    summary = build_summary(df_fold, df_oof)
    per_class = build_per_class(df_oof)
    cm_long, mats = build_confusions(df_oof)
    ab = build_ab_comparison(df_fold, df_oof)

    fmt = dict(index=False, float_format="%.6f", encoding="utf-8")
    summary.to_csv(out / "cv_summary.csv", **fmt)
    df_fold.to_csv(out / "cv_per_fold.csv", **fmt)
    per_class.to_csv(out / "cv_per_class.csv", **fmt)
    cm_long.to_csv(out / "confusion_matrices.csv", **fmt)
    ab.to_csv(out / "ab_comparison.csv", **fmt)
    df_oof.to_csv(out / "oof_predictions.csv", **fmt)
    write_metadata(out, df, args.data, warning_notes)
    save_confusion_pngs(mats, out / "confusion_png")

    show = summary[["config"]].copy()
    for m in ("accuracy", "macro_precision", "macro_recall", "macro_f1"):
        show[m] = [f"{a:.4f} +/- {b:.4f}" for a, b in zip(summary[f"{m}_mean"], summary[f"{m}_std"])]
    show["conv_warn"] = summary["convergence_warnings_total"]
    print("\n=== Ringkasan (rata-rata +/- simpangan baku antar 5 fold, data validasi) ===")
    print(show.to_string(index=False))
    print_decision_criteria(ab)
    if any(warning_notes.values()):
        print("\nCatatan: ada peringatan selain konvergensi, lihat other_warnings di run_metadata.json")
    print(f"\nSelesai. Hasil tersimpan di: {out.resolve()}")


if __name__ == "__main__":
    main()
