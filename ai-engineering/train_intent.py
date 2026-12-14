"""
train_intent.py - Pelatihan akhir model intent Codeva ServiceHub (AI Engineering).

Alur (semua keputusan model dibuat dari data TRAIN saja):
  1. Baseline  : svm_char_A (konfigurasi final eksperimen awal) dengan preprocessing baru.
  2. Tuning    : grid search hyperparameter + varian preprocessing lewat 5-fold stratified CV
                 (fold sama dengan eksperimen awal: StratifiedKFold(5, shuffle, 42)).
  3. Nested CV : estimasi tidak bias untuk PROSEDUR tuning (grid dipilih ulang di tiap fold luar).
  4. Final     : konfigurasi terbaik + kalibrasi sigmoid (CalibratedClassifierCV) agar ada
                 predict_proba yang bisa dipakai sebagai confidence.
  5. Threshold : ditentukan dari probabilitas out-of-fold DATA TRAIN dengan aturan tetap.
  6. Uji akhir : model final diuji SEKALI pada data held-out (intent_test.csv).
                 Skrip menolak berjalan ulang kalau hasil uji sudah ada (kecuali --force).

Cara pakai (dari root repo, memakai Python dengan scikit-learn==1.6.1 agar cocok dengan
services/ai/requirements.txt):
    python ai-engineering/train_intent.py
"""
import argparse
import os
os.environ.setdefault("PYTHONWARNINGS", "ignore")  # senyapkan OptimizeWarning scipy (tidak berpengaruh ke hasil)
import hashlib
import json
import platform
import sys
import time
import warnings
from datetime import datetime
from functools import partial
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from joblib import Parallel, delayed
from sklearn.calibration import CalibratedClassifierCV
from sklearn.exceptions import ConvergenceWarning
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix,
                             f1_score)
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "ai"))
from app.ml.preprocessing import preprocess_text  # noqa: E402  (modul yang sama dengan produksi)

RANDOM_STATE = 42
N_SPLITS = 5
LABELS = ["service_status", "service_information", "technician_availability",
          "complaint", "other"]
# intent_v2.csv = intent_v1.csv (481 baris, eksperimen awal) + 64 baris bahasa gaul/singkatan/typo (analisis kesalahan 2026-12-06).
# intent_v1.csv (sha256 4846a212...) tetap disimpan sebagai data asli; model v1 dibandingkan lewat evaluate_slang_probe.py.
TRAIN_SHA256 = "c81bd803a8e4bebddce17b0e5de6f05e75b51d3c14bb8d9f4689522eef77efdc"

# ------------------------------------------------------------------ aturan threshold (tetap)
# Threshold confidence = probabilitas terkecil di grid yang membuat akurasi prediksi yang
# DITERIMA >= TARGET_ACCEPTED_ACC dengan cakupan >= MIN_COVERAGE, dihitung dari OOF TRAIN.
PROB_GRID = [0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90]
TARGET_ACCEPTED_ACC = 0.95
MIN_COVERAGE = 0.70


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def build_pipeline(clf="svm", features="char", ngram=(2, 5), C=1.0, keep_qmark=False,
                   class_weight=None):
    prep = partial(preprocess_text, keep_question_mark=keep_qmark)
    if features == "word":
        tfidf = TfidfVectorizer(preprocessor=prep, analyzer="word", ngram_range=ngram,
                                token_pattern=r"(?u)\b\w+\b", sublinear_tf=True)
    else:
        tfidf = TfidfVectorizer(preprocessor=prep, analyzer="char_wb", ngram_range=ngram,
                                sublinear_tf=True)
    if clf == "lr":
        est = LogisticRegression(C=C, max_iter=2000, random_state=RANDOM_STATE,
                                 class_weight=class_weight)
    else:
        est = LinearSVC(C=C, random_state=RANDOM_STATE, class_weight=class_weight)
    return Pipeline([("tfidf", tfidf), ("clf", est)])


def folds(X, y):
    return list(StratifiedKFold(N_SPLITS, shuffle=True, random_state=RANDOM_STATE).split(X, y))


def _fit_eval(params, X, y, tr, va):
    warnings.simplefilter("ignore", ConvergenceWarning)
    pipe = build_pipeline(**params).fit(X[tr], y[tr])
    pred = pipe.predict(X[va])
    return f1_score(y[va], pred, average="macro"), accuracy_score(y[va], pred)


def cv_score(params, X, y, fold_list):
    res = [_fit_eval(params, X, y, tr, va) for tr, va in fold_list]
    f1s, accs = zip(*res)
    return {"f1_mean": float(np.mean(f1s)), "f1_std": float(np.std(f1s, ddof=1)),
            "acc_mean": float(np.mean(accs)), "f1_folds": [float(v) for v in f1s]}


def grid_configs(reduced=False):
    cfgs = []
    ngram_char = [(2, 4), (2, 5), (3, 5)]
    for qm in (False, True):
        for ng in ngram_char:
            for C in (0.1, 0.3, 1.0, 3.0):
                cfgs.append(dict(clf="svm", features="char", ngram=ng, C=C, keep_qmark=qm))
    if reduced:
        return cfgs
    for qm in (False, True):
        for C in (0.1, 0.3, 1.0, 3.0):
            cfgs.append(dict(clf="svm", features="word", ngram=(1, 2), C=C, keep_qmark=qm))
        for ng in ngram_char:
            for C in (1.0, 10.0, 100.0):
                cfgs.append(dict(clf="lr", features="char", ngram=ng, C=C, keep_qmark=qm))
        for C in (1.0, 10.0, 100.0):
            cfgs.append(dict(clf="lr", features="word", ngram=(1, 2), C=C, keep_qmark=qm))
    return cfgs


def cfg_name(c):
    return (f"{c['clf']}_{c['features']}{c['ngram'][0]}-{c['ngram'][1]}_C{c['C']:g}"
            f"_{'B' if c['keep_qmark'] else 'A'}")


def nested_cv(X, y, outer):
    """Estimasi tidak bias untuk prosedur 'pilih config terbaik lewat CV' (grid dikecilkan)."""
    cfgs = grid_configs(reduced=True)
    scores = []
    for tr, va in outer:
        inner = list(StratifiedKFold(N_SPLITS, shuffle=True, random_state=RANDOM_STATE + 1)
                     .split(X[tr], y[tr]))
        inner_res = Parallel(n_jobs=-1)(
            delayed(cv_score)(c, X[tr], y[tr], inner) for c in cfgs)
        best = cfgs[int(np.argmax([r["f1_mean"] for r in inner_res]))]
        pipe = build_pipeline(**best).fit(X[tr], y[tr])
        scores.append(f1_score(y[va], pipe.predict(X[va]), average="macro"))
    return scores


def calibrated(params):
    """Pipeline lengkap (teks mentah -> proba) dengan kalibrasi sigmoid, satu SVM + satu kalibrator."""
    return CalibratedClassifierCV(estimator=build_pipeline(**params), method="sigmoid",
                                  cv=5, ensemble=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", default=str(ROOT / "ai-engineering/data/intent_v2.csv"))
    ap.add_argument("--test", default=str(ROOT / "ai-engineering/data/intent_test.csv"))
    ap.add_argument("--out", default=str(ROOT / "ai-engineering/hasil"))
    ap.add_argument("--model-out", default=str(ROOT / "models/intent_classifier.joblib"))
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--skip-nested", action="store_true")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    final_flag = out / "intent_test_final.json"
    if final_flag.exists() and not args.force:
        sys.exit("DIBATALKAN: uji held-out sudah pernah dijalankan. Pakai --force jika sengaja.")
    if Path(args.train).name == Path(args.test).name:
        sys.exit("File train dan test tidak boleh sama.")

    tr_df = pd.read_csv(args.train)
    assert sha256(args.train) == TRAIN_SHA256, "Isi data train berbeda dari versi yang tercatat (intent_v2.csv)."
    X = tr_df["text"].to_numpy()
    y = tr_df["intent"].to_numpy()
    assert set(y) == set(LABELS)

    # ---- 0. keseimbangan kelas
    counts = tr_df["intent"].value_counts().reindex(LABELS)
    ratio = float(counts.max() / counts.min())
    print("Distribusi kelas train:\n", counts.to_string(), f"\nrasio max/min = {ratio:.2f}")
    counts.rename("n").to_csv(out / "intent_class_balance.csv")

    fl = folds(X, y)

    # ---- 1. baseline
    base_cfg = dict(clf="svm", features="char", ngram=(2, 5), C=1.0, keep_qmark=False)
    base = cv_score(base_cfg, X, y, fl)
    print(f"Baseline svm_char_A (preprocessing baru): F1={base['f1_mean']:.4f} ± {base['f1_std']:.4f}")

    # ---- 2. grid
    cfgs = grid_configs()
    t0 = time.time()
    res = Parallel(n_jobs=-1)(delayed(cv_score)(c, X, y, fl) for c in cfgs)
    print(f"Grid {len(cfgs)} konfigurasi selesai dalam {time.time()-t0:.0f} dtk")
    rows = []
    for c, r in zip(cfgs, res):
        rows.append({"config": cfg_name(c), "classifier": c["clf"], "features": c["features"],
                     "ngram": f"{c['ngram'][0]}-{c['ngram'][1]}", "C": c["C"],
                     "varian": "B" if c["keep_qmark"] else "A",
                     "macro_f1_mean": r["f1_mean"], "macro_f1_std": r["f1_std"],
                     "accuracy_mean": r["acc_mean"]})
    grid_df = pd.DataFrame(rows).sort_values("macro_f1_mean", ascending=False)
    grid_df.to_csv(out / "intent_tuning_grid.csv", index=False)
    best_i = int(np.argmax([r["f1_mean"] for r in res]))
    best_cfg, best = cfgs[best_i], res[best_i]
    print(f"Terbaik: {cfg_name(best_cfg)}  F1={best['f1_mean']:.4f} ± {best['f1_std']:.4f}")

    # ---- ablasi class_weight pada config terbaik (data seimbang -> diharapkan tak berpengaruh)
    cw = cv_score({**best_cfg, "class_weight": "balanced"}, X, y, fl)

    # ---- 3. nested CV
    nested = None
    if not args.skip_nested:
        t0 = time.time()
        ns = nested_cv(X, y, fl)
        nested = {"f1_folds": ns, "f1_mean": float(np.mean(ns)), "f1_std": float(np.std(ns, ddof=1))}
        print(f"Nested CV (prosedur tuning, grid dikecilkan): {nested['f1_mean']:.4f} ± "
              f"{nested['f1_std']:.4f} ({time.time()-t0:.0f} dtk)")

    # ---- 4. OOF probabilitas model final terkalibrasi (data train saja)
    warnings.simplefilter("ignore", ConvergenceWarning)
    P = np.zeros((len(X), len(LABELS)))
    pred_oof = np.empty(len(X), dtype=object)
    for tr, va in fl:
        m = calibrated(best_cfg).fit(X[tr], y[tr])
        proba = m.predict_proba(X[va])
        order = [list(m.classes_).index(l) for l in LABELS]
        P[va] = proba[:, order]
        pred_oof[va] = np.array(LABELS)[P[va].argmax(1)]
    oof_f1 = f1_score(y, pred_oof, average="macro")
    oof_f1_folds = [f1_score(y[va], pred_oof[va], average="macro") for _, va in fl]
    conf = P.max(1)
    correct = pred_oof == y
    thr_rows = []
    for tau in PROB_GRID:
        acc_mask = conf >= tau
        thr_rows.append({"threshold": tau, "coverage": float(acc_mask.mean()),
                         "accuracy_accepted": float(correct[acc_mask].mean()) if acc_mask.any() else np.nan,
                         "n_rejected": int((~acc_mask).sum()),
                         "errors_caught": int(((~acc_mask) & (~correct)).sum()),
                         "errors_total": int((~correct).sum())})
    thr_df = pd.DataFrame(thr_rows)
    thr_df.to_csv(out / "intent_threshold_oof.csv", index=False)
    ok = thr_df[(thr_df.accuracy_accepted >= TARGET_ACCEPTED_ACC) & (thr_df.coverage >= MIN_COVERAGE)]
    threshold = float(ok.iloc[0]["threshold"]) if len(ok) else None
    print(thr_df.round(3).to_string(index=False))
    print("Threshold terpilih:", threshold)

    # ---- 5. model final pada seluruh train
    final = calibrated(best_cfg).fit(X, y)
    assert list(final.classes_) == sorted(LABELS)

    # ---- 6. uji held-out (SEKALI)
    te = pd.read_csv(args.test)
    Xt, yt = te["text"].to_numpy(), te["intent"].to_numpy()
    overlap = set(map(str.lower, X)) & set(map(str.lower, Xt))
    assert not overlap, f"Ada teks test yang sama dengan train: {overlap}"
    pt = final.predict(Xt)
    cm = confusion_matrix(yt, pt, labels=LABELS)
    rep = classification_report(yt, pt, labels=LABELS, output_dict=True, zero_division=0)
    rng = np.random.default_rng(0)
    boots = []
    for _ in range(2000):
        idx = rng.integers(0, len(yt), len(yt))
        boots.append(f1_score(yt[idx], pt[idx], average="macro", labels=LABELS, zero_division=0))
    test_res = {
        "n_test": int(len(yt)), "accuracy": float(accuracy_score(yt, pt)),
        "macro_f1": float(f1_score(yt, pt, average="macro", labels=LABELS)),
        "macro_f1_ci95_bootstrap": [float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))],
        "per_class": {l: {k: float(rep[l][k]) for k in ("precision", "recall", "f1-score", "support")} for l in LABELS},
        "confusion_matrix_labels": LABELS, "confusion_matrix": cm.tolist(),
        "catatan": ("Test set (25 baris) sudah pernah dilihat pada eksperimen awal dan pada training model v2.0; "
                    "ini pemakaian ke-3. Model final dipilih lewat CV pada data train; hasil test di sini "
                    "hanya indikatif karena n kecil dan test sudah pernah dilihat."),
    }
    wrong = [{"text": t, "true": a, "pred": b} for t, a, b in zip(Xt, yt, pt) if a != b]
    test_res["salah_prediksi"] = wrong
    final_flag.write_text(json.dumps(test_res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"TEST: acc={test_res['accuracy']:.4f} macroF1={test_res['macro_f1']:.4f} "
          f"CI95={test_res['macro_f1_ci95_bootstrap']} salah={len(wrong)}")

    # ---- simpan model + metadata
    model_path = Path(args.model_out)
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(final, model_path, compress=3)
    meta = {
        "model_name": "intent_classifier", "model_version": "2.1.0-ae",
        "task": "text_classification (5 intent)", "labels": LABELS,
        "algorithm": f"CalibratedClassifierCV(sigmoid) di atas Pipeline TF-IDF + {best_cfg['clf'].upper()}",
        "config": {**{k: (list(v) if isinstance(v, tuple) else v) for k, v in best_cfg.items()}},
        "confidence_threshold": threshold,
        "threshold_rule": f"akurasi diterima >= {TARGET_ACCEPTED_ACC} dan cakupan >= {MIN_COVERAGE} pada OOF train",
        "training_date": datetime.now().strftime("%Y-%m-%d"),
        "train_file": Path(args.train).name, "train_sha256": TRAIN_SHA256, "n_train": int(len(X)),
        "dataset_type": "synthetic_hand_written (dibuat tim AE; bukan percakapan pelanggan nyata)",
        "env": {"python": platform.python_version(), "scikit_learn": sklearn.__version__,
                "numpy": np.__version__, "pandas": pd.__version__},
        "cv": {"baseline_f1": base["f1_mean"], "tuned_f1": best["f1_mean"], "tuned_f1_std": best["f1_std"],
               "oof_calibrated_f1": float(oof_f1), "nested_f1": nested["f1_mean"] if nested else None},
        "test": {"macro_f1": test_res["macro_f1"], "accuracy": test_res["accuracy"], "n": test_res["n_test"]},
        "limitations": [
            "Data sintetis tulisan tangan; belum diuji pada chat pelanggan nyata.",
            "Test set hanya 25 baris dan sudah pernah dilihat berkali-kali -> estimasi kasar.",
            "Tidak ada kelas HUMAN_HANDOFF / GENERAL_FAQ; handoff ditangani aturan eksplisit di assistant.py.",
        ],
        "artifact_filename": model_path.name,
    }
    (out / "intent_classifier.metadata.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    run = {"baseline": {**base, "config": cfg_name(base_cfg)},
           "best": {**best, "config": cfg_name(best_cfg)},
           "class_weight_balanced_ablation": cw, "nested": nested,
           "class_balance_ratio_max_min": ratio, "oof_macro_f1": float(oof_f1),
           "oof_macro_f1_folds": [float(v) for v in oof_f1_folds], "threshold": threshold,
           "n_grid": len(cfgs)}
    (out / "intent_run_summary.json").write_text(json.dumps(run, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Model disimpan:", model_path, f"({model_path.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
