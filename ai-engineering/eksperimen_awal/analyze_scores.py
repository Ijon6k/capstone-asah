"""
analyze_scores.py - Opsi A: analisis skor decision_function OUT-OF-FOLD untuk svm_char_A.

Tujuan: melihat apakah skor LinearSVC bisa dipakai sebagai ukuran keyakinan untuk
fallback chatbot. Ini analisis EKSPLORASI. Script ini TIDAK menetapkan ambang
confidence maupun teks fallback; keputusan itu menunggu hasil dan kesepakatan tim.

Aturan yang ditanamkan:
- Hanya data TRAIN (481 baris). Tidak ada argumen untuk file test, dan tidak ada
  hasil test yang dibaca.
- Fold SAMA dengan run_cv.py: StratifiedKFold(5, shuffle=True, random_state=42).
- Konfigurasi dikunci: svm_char_A (LinearSVC + TF-IDF char_wb 2-5 + preprocessing
  Varian A). Dataset, preprocessing, dan model tidak diubah.
- Skor "out-of-fold": skor tiap kalimat berasal dari model yang TIDAK pernah
  melihat kalimat itu saat dilatih.
- Isi file train harus sama dengan data yang dipakai saat cross-validation (cek hash).

Cara pakai (dari folder yang berisi preprocessing.py, pipelines.py, analyze_scores.py,
file train, dan folder cv_results/ hasil run_cv.py):
    python analyze_scores.py --train intent_v1.csv
"""
import argparse
import hashlib
import json
import platform
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # agar import berjalan dari folder mana pun

import numpy as np
import pandas as pd
import sklearn
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold

from pipelines import RANDOM_STATE, build_pipeline

# ---- Konfigurasi final (dikunci) ----------------------------------------------------
FINAL_CONFIG_NAME = "svm_char_A"
FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK = "svm", "char", False
N_SPLITS = 5
CV_TRAIN_SHA256 = "4846a212870ad494d60720c622aa7c7ca9fdc83b059b9988efda60d97f0579e8"

LABELS = ["service_status", "service_information", "technician_availability",
          "complaint", "other"]
REJECT_FRACTIONS = [round(0.05 * i, 2) for i in range(0, 11)]   # 0% sampai 50% dialihkan
METRICS = ["margin", "top_score"]
N_BOOT = 2000
EXPECTED_TRAIN_ROWS = 481
EXPECTED_ALWAYS_WRONG = 18      # hasil analisis CV sebelumnya
EXPECTED_CONFIGS = 8


# --------------------------------------------------------------------------- util
def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_train(path):
    path = Path(path)
    if path.name.lower() == "intent_test_v1.csv":
        sys.exit("DIBATALKAN: script ini tidak boleh memakai file test.")
    if not path.exists():
        sys.exit(f"File train tidak ditemukan: {path.resolve()}")
    df = pd.read_csv(path)
    if list(df.columns) != ["text", "intent"]:
        sys.exit(f"Kolom harus ['text', 'intent'], ditemukan: {list(df.columns)}")
    if df.isna().any().any() or (df["text"].astype(str).str.strip() == "").any():
        sys.exit("Ada nilai kosong pada data train.")
    unknown, missing = set(df["intent"]) - set(LABELS), set(LABELS) - set(df["intent"])
    if unknown or missing:
        sys.exit(f"Label tidak sesuai. Tidak dikenal: {sorted(unknown)}; hilang: {sorted(missing)}")
    h = sha256(path)
    if h != CV_TRAIN_SHA256:
        sys.exit("DIBATALKAN: isi file train BERBEDA dari data yang dipakai pada cross-validation.\n"
                 f"  hash saat CV : {CV_TRAIN_SHA256}\n  hash file ini: {h}")
    return df, h


def wilson_interval(k, n, z=1.96):
    p = k / n
    denom = 1 + z ** 2 / n
    centre = (p + z ** 2 / (2 * n)) / denom
    half = z * ((p * (1 - p) / n + z ** 2 / (4 * n ** 2)) ** 0.5) / denom
    return centre - half, centre + half


# ------------------------------------------------------------- skor out-of-fold
def compute_oof_scores(X, y):
    """Latih ulang svm_char_A per fold (fold sama dengan CV) dan ambil decision_function."""
    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    n = len(X)
    scores = np.full((n, len(LABELS)), np.nan)
    fold_of = np.zeros(n, dtype=int)
    argmax_vs_predict_mismatch = 0
    for fold_no, (tr_idx, va_idx) in enumerate(skf.split(X, y), start=1):
        pipe = build_pipeline(FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK)  # baru, belum di-fit
        pipe.fit(X.iloc[tr_idx], y.iloc[tr_idx])          # hanya data latih fold ini
        dec = pipe.decision_function(X.iloc[va_idx])      # (n_val, 5); kolom mengikuti pipe.classes_
        order = [list(pipe.classes_).index(lab) for lab in LABELS]
        scores[va_idx, :] = dec[:, order]                 # urutkan kolom ke urutan LABELS
        fold_of[va_idx] = fold_no
        pred_fold = pipe.predict(X.iloc[va_idx])
        argmax_vs_predict_mismatch += int((np.array(LABELS)[scores[va_idx].argmax(1)] != pred_fold).sum())

    y_arr = y.to_numpy()
    pred = np.array(LABELS)[scores.argmax(1)]
    top = scores.max(1)
    second = np.sort(scores, axis=1)[:, -2]
    true_idx = np.array([LABELS.index(t) for t in y_arr])
    true_score = scores[np.arange(n), true_idx]
    df = pd.DataFrame({
        "csv_row": np.arange(n) + 2,                      # nomor baris di file CSV (header = baris 1)
        "fold": fold_of, "text": X.to_numpy(), "true": y_arr, "pred": pred,
        "correct": pred == y_arr,
        "top_score": top, "second_score": second, "margin": top - second,
        "true_score": true_score,
        "true_class_rank": 1 + (scores > true_score[:, None]).sum(1)})
    for j, lab in enumerate(LABELS):
        df[f"score_{lab}"] = scores[:, j]
    return df, argmax_vs_predict_mismatch


# ---------------------------------------------------------------------- analisis
def describe_by_group(df):
    rows = []
    for metric in METRICS:
        for name, mask in [("benar", df["correct"]), ("salah", ~df["correct"])]:
            v = df.loc[mask, metric]
            q = v.quantile([0.1, 0.25, 0.5, 0.75, 0.9])
            rows.append({"metric": metric, "group": name, "n": int(len(v)), "mean": v.mean(),
                         "std": v.std(), "min": v.min(), "p10": q[0.1], "p25": q[0.25],
                         "median": q[0.5], "p75": q[0.75], "p90": q[0.9], "max": v.max()})
    return pd.DataFrame(rows)


def auroc_with_ci(correct, score, n_boot=N_BOOT, seed=0):
    """AUROC: peluang skor sebuah prediksi BENAR lebih tinggi daripada prediksi SALAH (0,5 = acak)."""
    correct, score = np.asarray(correct, bool), np.asarray(score, float)
    if correct.all() or (~correct).all():
        return float("nan"), float("nan"), float("nan")
    point = roc_auc_score(correct, score)
    rng, n, vals = np.random.default_rng(seed), len(correct), []
    for _ in range(n_boot):
        i = rng.integers(0, n, n)
        if correct[i].all() or (~correct[i]).all():
            continue
        vals.append(roc_auc_score(correct[i], score[i]))
    lo, hi = np.percentile(vals, [2.5, 97.5])
    return point, float(lo), float(hi)


def coverage_rows(df, metric, thresholds, reject_fractions=None):
    """Untuk tiap ambang: pesan dengan skor >= ambang dijawab langsung, sisanya dialihkan."""
    n, total_err = len(df), int((~df["correct"]).sum())
    rows = []
    for i, tau in enumerate(thresholds):
        acc_mask = df[metric] >= tau
        k = int(acc_mask.sum())
        if k == 0:
            continue
        sub, rej = df[acc_mask], df[~acc_mask]
        n_ok = int(sub["correct"].sum())
        lo, hi = wilson_interval(n_ok, k)
        present = [lab for lab in LABELS if (sub["true"] == lab).any()]
        rows.append({
            "metric": metric,
            "reject_fraction_target": reject_fractions[i] if reject_fractions else np.nan,
            "threshold": tau, "n_accepted": k, "coverage": k / n,
            "accuracy_accepted": n_ok / k, "acc_ci95_low": lo, "acc_ci95_high": hi,
            "macro_f1_accepted": f1_score(sub["true"], sub["pred"], labels=present,
                                          average="macro", zero_division=0),
            "n_classes_present": len(present),
            "errors_in_accepted": k - n_ok,
            "n_rejected": int(len(rej)), "errors_rejected": int((~rej["correct"]).sum()),
            "share_of_all_errors_rejected": (~rej["correct"]).sum() / total_err if total_err else np.nan,
            "correct_rejected": int(rej["correct"].sum()),
            "accuracy_rejected": rej["correct"].mean() if len(rej) else np.nan})
    return rows


def build_coverage_tables(df):
    quant, fixed = [], []
    for metric in METRICS:
        taus = [float(np.quantile(df[metric], rf)) for rf in REJECT_FRACTIONS]
        quant += coverage_rows(df, metric, taus, REJECT_FRACTIONS)
        vmin, vmax = df[metric].min(), df[metric].max()
        grid = np.round(np.arange(np.floor(vmin * 10) / 10, vmax + 1e-9, 0.1), 2)
        fixed += coverage_rows(df, metric, [float(t) for t in grid])
    return pd.DataFrame(quant), pd.DataFrame(fixed)


def per_predicted_class(df):
    rows = []
    for lab in LABELS:
        g = df[df["pred"] == lab]
        rows.append({"predicted_class": lab, "n": int(len(g)),
                     "accuracy": g["correct"].mean() if len(g) else np.nan,
                     "n_wrong": int((~g["correct"]).sum()),
                     "median_margin": g["margin"].median(), "median_top_score": g["top_score"].median()})
    return pd.DataFrame(rows)


def risk_coverage_curve(df, metric):
    d = df.sort_values(metric, ascending=False, kind="mergesort")
    c = d["correct"].to_numpy().astype(float)
    k = np.arange(1, len(d) + 1)
    return k / len(d), np.cumsum(c) / k


# -------------------------------------------------- 18 kalimat yang selalu salah
def load_cv_reference(cv_dir, train):
    """Baca oof_predictions.csv hasil run_cv.py (hanya data train; bukan hasil test)."""
    path = Path(cv_dir) / "oof_predictions.csv"
    if not path.exists():
        print(f"PERINGATAN: {path} tidak ditemukan -> analisis 18 kalimat dan pemeriksaan konsistensi dilewati.")
        return None
    o = pd.read_csv(path)
    need = {"config", "csv_row", "text", "true", "pred", "correct", "fold"}
    if not need.issubset(o.columns):
        print(f"PERINGATAN: kolom {sorted(need - set(o.columns))} tidak ada di {path} -> bagian ini dilewati.")
        return None
    first = o.drop_duplicates("csv_row")
    text_mismatch = sum(train["text"].iloc[int(r) - 2] != t for r, t in zip(first["csv_row"], first["text"]))
    wrong_all = o.groupby("csv_row")["correct"].apply(lambda s: bool((~s.astype(bool)).all()))
    return {"always_wrong_rows": sorted(int(r) for r in wrong_all[wrong_all].index),
            "n_configs": int(o["config"].nunique()), "text_mismatch": int(text_mismatch),
            "prev": o[o["config"] == FINAL_CONFIG_NAME].set_index("csv_row")}


def build_always_wrong_table(df, rows):
    aw = df[df["csv_row"].isin(rows)].copy()
    ok = df[df["correct"]]
    aw["gap_pred_minus_true"] = aw["top_score"] - aw["true_score"]
    for metric in METRICS:
        aw[f"{metric}_pct_among_correct"] = aw[metric].map(lambda v: (ok[metric] < v).mean() * 100)
        aw[f"{metric}_pct_among_all"] = aw[metric].map(lambda v: (df[metric] < v).mean() * 100)
    cols = ["csv_row", "text", "true", "pred", "top_score", "second_score", "margin", "true_score",
            "gap_pred_minus_true", "true_class_rank", "top_score_pct_among_correct",
            "margin_pct_among_correct", "top_score_pct_among_all", "margin_pct_among_all"]
    return aw.sort_values("margin", ascending=False)[cols]


def build_caught_table(df, always_rows):
    """Berapa kesalahan yang ikut dialihkan ke fallback pada tiap ambang (kuantil)."""
    wrong = df[~df["correct"]]
    groups = {"semua_kesalahan": wrong}
    if always_rows is not None:
        isaw = wrong["csv_row"].isin(always_rows)
        groups["selalu_salah_di_semua_config"] = wrong[isaw]
        groups["kesalahan_lainnya"] = wrong[~isaw]
    rows = []
    for metric in METRICS:
        for rf in REJECT_FRACTIONS:
            tau = float(np.quantile(df[metric], rf))
            for name, g in groups.items():
                rows.append({"metric": metric, "reject_fraction_target": rf, "threshold": tau,
                             "group": name, "n_in_group": int(len(g)),
                             "n_rejected": int((g[metric] < tau).sum()),
                             "share_rejected": (g[metric] < tau).mean() if len(g) else np.nan})
    return pd.DataFrame(rows)


# --------------------------------------------------------------------------- plot
def save_plots(df, out):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib tidak terpasang -> gambar dilewati (CSV tetap tersimpan).")
        return
    fig, ax = plt.subplots(figsize=(7, 5))
    for metric, label in [("margin", "margin (skor tertinggi - skor kedua)"), ("top_score", "skor tertinggi")]:
        cov, acc = risk_coverage_curve(df, metric)
        ax.plot(cov * 100, acc * 100, label=label)
    ax.axhline(df["correct"].mean() * 100, ls="--", color="gray", label="tanpa fallback (coverage 100%)")
    ax.set_xlabel("Coverage: % pesan yang dijawab langsung")
    ax.set_ylabel("Accuracy pada pesan yang dijawab (%)")
    ax.set_title(f"Coverage vs accuracy, {FINAL_CONFIG_NAME} (out-of-fold, n={len(df)})\n"
                 "kiri-bawah kurva berisi sedikit pesan: sangat berfluktuasi")
    ax.legend(); fig.tight_layout(); fig.savefig(out / "risk_coverage.png", dpi=120); plt.close(fig)

    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    for ax, metric in zip(axes, METRICS):
        bins = np.histogram_bin_edges(df[metric], bins=25)
        ax.hist(df.loc[df["correct"], metric], bins=bins, alpha=0.6, label="prediksi benar")
        ax.hist(df.loc[~df["correct"], metric], bins=bins, alpha=0.7, label="prediksi salah")
        ax.set_xlabel(metric); ax.set_ylabel("jumlah kalimat"); ax.legend()
    fig.suptitle("Distribusi skor out-of-fold: benar vs salah"); fig.tight_layout()
    fig.savefig(out / "score_histograms.png", dpi=120); plt.close(fig)


# -------------------------------------------------------------------------- main
def main():
    parser = argparse.ArgumentParser(description=f"Analisis skor out-of-fold {FINAL_CONFIG_NAME} (data train saja)")
    parser.add_argument("--train", default="intent_dataset_v1_simple.csv", help="CSV data TRAIN")
    parser.add_argument("--cv-results", default="cv_results", help="folder hasil run_cv.py")
    parser.add_argument("--out", default="score_analysis", help="folder output")
    args, _ = parser.parse_known_args()   # aman dijalankan juga dari Colab/Jupyter

    train, train_sha = load_train(args.train)
    X, y = train["text"], train["intent"]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    pd.set_option("display.width", 220)
    pd.set_option("display.max_columns", 30)
    pd.set_option("display.max_colwidth", 80)

    print(f"Train : {args.train} ({len(train)} baris) | hash sama dengan data CV: YA")
    if len(train) != EXPECTED_TRAIN_ROWS:
        print(f"PERINGATAN: baris train {len(train)}, diharapkan {EXPECTED_TRAIN_ROWS}.")
    print(f"scikit-learn {sklearn.__version__} | pandas {pd.__version__} | numpy {np.__version__}")
    print(f"Konfigurasi: {FINAL_CONFIG_NAME}, {N_SPLITS}-fold stratified, random_state={RANDOM_STATE}\n")

    df, argmax_mismatch = compute_oof_scores(X, y)
    print(f"Skor out-of-fold dihitung untuk {len(df)} kalimat. "
          f"Accuracy out-of-fold = {df['correct'].mean():.4f} ({int(df['correct'].sum())}/{len(df)} benar)")
    print(f"Pemeriksaan: argmax(decision_function) berbeda dari predict() pada {argmax_mismatch} kalimat (diharapkan 0)")

    # ---- Konsistensi dengan hasil CV sebelumnya -------------------------------------
    ref = load_cv_reference(args.cv_results, train)
    consistency = {"checked": False}
    always_rows = None
    if ref is not None:
        prev = ref["prev"]
        cur = df.set_index("csv_row")
        fold_mm = int((prev["fold"].reindex(cur.index) != cur["fold"]).sum())
        pred_mm = int((prev["pred"].reindex(cur.index) != cur["pred"]).sum())
        always_rows = ref["always_wrong_rows"]
        consistency = {"checked": True, "n_configs_in_cv_file": ref["n_configs"],
                       "text_mismatch_vs_train": ref["text_mismatch"],
                       "fold_mismatch_vs_previous_cv": fold_mm, "pred_mismatch_vs_previous_cv": pred_mm,
                       "n_always_wrong": len(always_rows)}
        print("\n=== Konsistensi dengan hasil 5-fold CV sebelumnya (cv_results/oof_predictions.csv) ===")
        print(f"Teks di file CV cocok dengan file train      : {'YA' if ref['text_mismatch'] == 0 else 'TIDAK (' + str(ref['text_mismatch']) + ' beda)'}")
        print(f"Fold sama dengan CV sebelumnya (beda: {fold_mm})  : {'YA' if fold_mm == 0 else 'TIDAK'}")
        print(f"Prediksi sama dengan CV sebelumnya (beda: {pred_mm}): {'YA' if pred_mm == 0 else 'TIDAK'}")
        print(f"Jumlah config di file CV: {ref['n_configs']} (diharapkan {EXPECTED_CONFIGS}) | "
              f"kalimat yang salah di SEMUA config: {len(always_rows)} (analisis sebelumnya: {EXPECTED_ALWAYS_WRONG})")
        if fold_mm or pred_mm or ref["text_mismatch"] or ref["n_configs"] != EXPECTED_CONFIGS \
                or len(always_rows) != EXPECTED_ALWAYS_WRONG:
            print("PERINGATAN: ada ketidaksesuaian dengan hasil sebelumnya. Sertakan bagian ini saat mengirim hasil.")

    # ---- 4. Skor benar vs salah ---------------------------------------------------------
    desc = describe_by_group(df)
    auc_rows = []
    for metric in METRICS:
        p, lo, hi = auroc_with_ci(df["correct"], df[metric])
        auc_rows.append({"metric": metric, "auroc": p, "ci95_low": lo, "ci95_high": hi,
                         "n_correct": int(df["correct"].sum()), "n_wrong": int((~df["correct"]).sum())})
    auc = pd.DataFrame(auc_rows)
    per_cls = per_predicted_class(df)
    print("\n=== Skor out-of-fold: prediksi BENAR vs SALAH ===")
    print(desc.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    print("\nAUROC (peluang skor prediksi benar > skor prediksi salah; 0,5 = tidak lebih baik dari acak):")
    print(auc.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    print("\nPer kelas prediksi:")
    print(per_cls.to_string(index=False, float_format=lambda v: f"{v:.3f}"))

    # ---- 5. Coverage vs accuracy ----------------------------------------------------------
    cov_q, cov_fixed = build_coverage_tables(df)
    show = ["reject_fraction_target", "threshold", "coverage", "n_accepted", "accuracy_accepted",
            "acc_ci95_low", "acc_ci95_high", "errors_in_accepted", "share_of_all_errors_rejected"]
    print("\n=== Coverage vs accuracy (ambang = kuantil skor; EKSPLORASI, bukan keputusan) ===")
    for metric in METRICS:
        print(f"\n-- metrik: {metric} (pesan dengan {metric} >= ambang dijawab langsung, sisanya dialihkan) --")
        print(cov_q[cov_q["metric"] == metric][show].to_string(index=False, float_format=lambda v: f"{v:.3f}"))

    # ---- 6. 18 kalimat yang selalu salah ---------------------------------------------------
    aw_table = None
    if always_rows is not None:
        aw_table = build_always_wrong_table(df, always_rows)
        ok = df[df["correct"]]
        print(f"\n=== {len(aw_table)} kalimat yang salah di semua config: seberapa yakin model? ===")
        print("(urut dari margin TERTINGGI; kolom *_pct_among_correct = % prediksi BENAR yang skornya lebih rendah)")
        print(aw_table[["csv_row", "true", "pred", "top_score", "margin", "gap_pred_minus_true",
                        "true_class_rank", "top_score_pct_among_correct", "margin_pct_among_correct"]]
              .to_string(index=False, float_format=lambda v: f"{v:.2f}"))
        for metric in METRICS:
            med = ok[metric].median()
            n_hi = int((aw_table[metric] >= med).sum())
            print(f"{metric}: {n_hi} dari {len(aw_table)} kalimat punya skor >= median prediksi benar ({med:.3f})")
        print("\nKalimat:")
        for _, r in aw_table.iterrows():
            print(f"  baris {r['csv_row']}: {r['true']} -> {r['pred']} | {r['text']}")
    caught = build_caught_table(df, always_rows)

    # ---- Simpan ---------------------------------------------------------------------------
    fmt = dict(index=False, float_format="%.6f", encoding="utf-8")
    df.to_csv(out / "oof_scores.csv", **fmt)
    desc.to_csv(out / "score_summary_correct_vs_wrong.csv", **fmt)
    auc.to_csv(out / "score_auroc.csv", **fmt)
    per_cls.to_csv(out / "per_predicted_class.csv", **fmt)
    cov_q.to_csv(out / "coverage_quantile.csv", **fmt)
    cov_fixed.to_csv(out / "coverage_fixed_grid.csv", **fmt)
    caught.to_csv(out / "errors_caught_by_threshold.csv", **fmt)
    if aw_table is not None:
        aw_table.to_csv(out / "always_wrong_sentences.csv", **fmt)
    save_plots(df, out)

    here = Path(__file__).resolve().parent
    meta = {"run_at": datetime.now().isoformat(timespec="seconds"),
            "python": platform.python_version(), "platform": platform.platform(),
            "scikit_learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
            "train_file": str(args.train), "train_sha256": train_sha, "n_rows": int(len(train)),
            "config": FINAL_CONFIG_NAME, "cv": {"n_splits": N_SPLITS, "shuffle": True, "random_state": RANDOM_STATE},
            "oof_accuracy": float(df["correct"].mean()),
            "argmax_vs_predict_mismatch": argmax_mismatch, "consistency_with_previous_cv": consistency,
            "bootstrap": {"n_boot": N_BOOT, "seed": 0},
            "uses_test_data": False,
            "note": "Analisis eksplorasi. Tidak ada ambang atau teks fallback yang ditetapkan.",
            "script_sha256": {nm: sha256(here / nm) for nm in ("analyze_scores.py", "pipelines.py", "preprocessing.py")}}
    (out / "analysis_metadata.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")

    print(f"\nSelesai. Hasil tersimpan di: {out.resolve()}")
    print("Ingat: ini analisis eksplorasi pada data train. Belum ada ambang atau teks fallback yang ditetapkan.")


if __name__ == "__main__":
    main()