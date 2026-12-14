"""
calibrate_scores.py - Opsi B: kalibrasi sigmoid (CalibratedClassifierCV) untuk svm_char_A,
dibandingkan dengan SVM tanpa kalibrasi (margin dari Opsi A).

Ini analisis EKSPLORASI untuk membantu desain confidence/fallback. Script ini TIDAK
menetapkan ambang produksi maupun teks fallback, dan tidak mengubah dataset,
preprocessing, atau model final.

Aturan yang ditanamkan:
- Hanya data TRAIN (481 baris). Tidak ada argumen untuk file test dan tidak ada hasil
  test yang dibaca.
- Fold LUAR sama dengan run_cv.py / analyze_scores.py:
  StratifiedKFold(5, shuffle=True, random_state=42).
- Konfigurasi dasar dikunci: svm_char_A (Varian A + TF-IDF char_wb 2-5 + LinearSVC bawaan).
- Kalibrasi dilakukan DI DALAM data latih tiap fold luar: CalibratedClassifierCV
  membungkus Pipeline LENGKAP (TF-IDF + SVM), sehingga TF-IDF dan SVM di-fit ulang di
  setiap fold DALAM (cv=5 internal). Data validasi fold luar tidak pernah dipakai untuk
  melatih TF-IDF, SVM, maupun kalibrator. Ini diverifikasi otomatis (lihat leak_check).

Tiga model yang dibandingkan (semuanya diukur pada prediksi out-of-fold):
  svm_raw          : svm_char_A tanpa kalibrasi (ukuran keyakinan: margin dan top_score)
  sigmoid_ensemble : CalibratedClassifierCV(sigmoid, ensemble=True)  [bawaan sklearn; UTAMA]
                     = rata-rata 5 pasangan (SVM + kalibrator), tiap SVM dilatih pada 80%
                     data latih. Ini MODEL BARU, bukan svm_char_A yang sama.
  sigmoid_single   : CalibratedClassifierCV(sigmoid, ensemble=False) [PEMBANDING]
                     = satu SVM yang dilatih pada seluruh data latih (sama seperti svm_char_A)
                     + satu kalibrator sigmoid dari skor cross-validated.

Cara pakai (dari folder yang berisi preprocessing.py, pipelines.py, calibrate_scores.py,
file train, dan, opsional, folder cv_results/ dan score_analysis/ hasil run sebelumnya):
    python calibrate_scores.py --train intent_v1.csv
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
from sklearn.calibration import CalibratedClassifierCV
from sklearn.exceptions import ConvergenceWarning
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold

from pipelines import RANDOM_STATE, build_pipeline

# ---- Konfigurasi (dikunci) ----------------------------------------------------------
FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK = "svm", "char", False   # svm_char_A
N_SPLITS = 5            # fold luar (sama dengan CV sebelumnya)
INNER_SPLITS = 5        # fold dalam untuk kalibrasi
CV_TRAIN_SHA256 = "4846a212870ad494d60720c622aa7c7ca9fdc83b059b9988efda60d97f0579e8"

LABELS = ["service_status", "service_information", "technician_availability",
          "complaint", "other"]
K = len(LABELS)
MODELS = ["svm_raw", "sigmoid_ensemble", "sigmoid_single"]
CAL_MODELS = ["sigmoid_ensemble", "sigmoid_single"]
MEASURES = [("svm_raw", "margin"), ("svm_raw", "top_score"),
            ("sigmoid_ensemble", "p_max"), ("sigmoid_ensemble", "p_margin"),
            ("sigmoid_single", "p_max"), ("sigmoid_single", "p_margin")]
REJECT_FRACTIONS = [round(0.05 * i, 2) for i in range(0, 11)]
PRINT_REJECT = [0.0, 0.10, 0.15, 0.20, 0.30]
PROB_GRID = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95]
N_BINS = 10
N_BOOT = 2000
EXPECTED_TRAIN_ROWS = 481
EXPECTED_ALWAYS_WRONG = 18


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


def reorder(arr, classes):
    """Urutkan kolom hasil model (mengikuti classes_ alfabetis) ke urutan LABELS."""
    return arr[:, [list(classes).index(lab) for lab in LABELS]]


def leak_check(pipe, X_tr, X_va):
    """Hitung n-gram yang HANYA ada di data validasi tetapi masuk vocabulary TF-IDF pipeline ini.
    Harus 0. Jika >0, data validasi ikut dipakai saat TF-IDF di-fit (kebocoran)."""
    tf = pipe.named_steps["tfidf"]
    analyzer = tf.build_analyzer()
    tr_grams, va_grams = set(), set()
    for t in X_tr:
        tr_grams.update(analyzer(t))
    for t in X_va:
        va_grams.update(analyzer(t))
    return len(((va_grams - tr_grams) & set(tf.vocabulary_)))


# ----------------------------------------------------------- skor out-of-fold (inti)
def compute_oof(X, y):
    outer = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    n = len(X)
    S = np.full((n, K), np.nan)                                   # decision_function SVM mentah
    P = {m: np.full((n, K), np.nan) for m in CAL_MODELS}          # probabilitas terkalibrasi
    fold_of = np.zeros(n, dtype=int)
    notes = {m: {"convergence_warnings": 0, "other": set()} for m in MODELS}
    leak = {"pipelines_checked": 0, "val_only_ngrams_in_vocab": 0, "positive_control_detected": None}
    mismatch = {m: 0 for m in CAL_MODELS}

    def record(model, caught):
        notes[model]["convergence_warnings"] += sum(issubclass(w.category, ConvergenceWarning) for w in caught)
        for w in caught:
            if not issubclass(w.category, ConvergenceWarning):
                notes[model]["other"].add(f"{w.category.__name__}: {w.message}")

    for fold_no, (tr_idx, va_idx) in enumerate(outer.split(X, y), start=1):
        X_tr, y_tr, X_va = X.iloc[tr_idx], y.iloc[tr_idx], X.iloc[va_idx]
        fold_of[va_idx] = fold_no
        print(f"  fold {fold_no}/{N_SPLITS} ...", end=" ", flush=True)

        # (1) SVM tanpa kalibrasi
        raw = build_pipeline(FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK)
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            raw.fit(X_tr, y_tr)
            dec = raw.decision_function(X_va)
        record("svm_raw", caught)
        S[va_idx] = reorder(dec, raw.classes_)
        leak["pipelines_checked"] += 1
        leak["val_only_ngrams_in_vocab"] += leak_check(raw, X_tr, X_va)

        # kontrol positif (fold 1): pemeriksa HARUS mendeteksi kebocoran jika TF-IDF sengaja di-fit pada data validasi
        if fold_no == 1:
            ctrl = build_pipeline(FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK)
            ctrl.named_steps["tfidf"].fit(pd.concat([X_tr, X_va]))
            leak["positive_control_detected"] = leak_check(ctrl, X_tr, X_va)

        # (2) dan (3) dengan kalibrasi sigmoid, di dalam data latih fold luar
        for name, ens in [("sigmoid_ensemble", True), ("sigmoid_single", False)]:
            inner_cv = StratifiedKFold(n_splits=INNER_SPLITS, shuffle=True, random_state=RANDOM_STATE)
            cal = CalibratedClassifierCV(
                estimator=build_pipeline(FINAL_CLASSIFIER, FINAL_FEATURES, FINAL_KEEP_QMARK),
                method="sigmoid", cv=inner_cv, ensemble=ens)
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                cal.fit(X_tr, y_tr)                    # hanya data latih fold luar ini
                proba = cal.predict_proba(X_va)
                pred_cal = cal.predict(X_va)
            record(name, caught)
            P[name][va_idx] = reorder(proba, cal.classes_)
            mismatch[name] += int((np.array(LABELS)[P[name][va_idx].argmax(1)] != pred_cal).sum())
            for cc in cal.calibrated_classifiers_:
                leak["pipelines_checked"] += 1
                leak["val_only_ngrams_in_vocab"] += leak_check(cc.estimator, X_tr, X_va)
        print("selesai")
    return S, P, fold_of, notes, leak, mismatch


def softmax(S):
    e = np.exp(S - S.max(1, keepdims=True))
    return e / e.sum(1, keepdims=True)


# ---------------------------------------------------------------------- metrik
def multiclass_brier(P, y_idx):
    """Brier multikelas: rata-rata dari jumlah kuadrat selisih probabilitas dan label one-hot (rentang 0-2)."""
    return float(np.mean(np.sum((P - np.eye(K)[y_idx]) ** 2, axis=1)))


def multiclass_log_loss(P, y_idx, eps=1e-15):
    """Log-loss = -rata-rata log(probabilitas kelas yang benar). Dihitung langsung (bukan sklearn.metrics.log_loss)
    karena fungsi itu mengasumsikan kolom berurutan alfabetis, sedangkan kolom di sini mengikuti urutan LABELS."""
    p = np.clip(P[np.arange(len(y_idx)), y_idx], eps, 1.0)
    return float(-np.mean(np.log(p)))


def model_metrics(pred, P, y, y_idx, fold_of):
    """Metrik gabungan out-of-fold dan per fold untuk satu model."""
    out = {"accuracy": float((pred == y).mean()),
           "macro_f1": float(f1_score(y, pred, labels=LABELS, average="macro", zero_division=0))}
    if P is not None:
        out["brier_multiclass"] = multiclass_brier(P, y_idx)
        out["log_loss"] = multiclass_log_loss(P, y_idx)
    per_fold = []
    for f in range(1, N_SPLITS + 1):
        m = fold_of == f
        r = {"fold": f, "n": int(m.sum()), "accuracy": float((pred[m] == y[m]).mean()),
             "macro_f1": float(f1_score(y[m], pred[m], labels=LABELS, average="macro", zero_division=0))}
        if P is not None:
            r["brier_multiclass"] = multiclass_brier(P[m], y_idx[m])
            r["log_loss"] = multiclass_log_loss(P[m], y_idx[m])
        per_fold.append(r)
    return out, per_fold


def reliability_table(conf, correct, n_bins=N_BINS):
    """Tabel kalibrasi: bin berisi jumlah sampel SAMA (equal-mass). ECE = rata-rata |akurasi - keyakinan| berbobot."""
    d = pd.DataFrame({"conf": np.asarray(conf, float), "correct": np.asarray(correct, bool)})
    d["bin"] = pd.qcut(d["conf"].rank(method="first"), n_bins, labels=False)
    rows = []
    for b, g in d.groupby("bin"):
        k, n = int(g["correct"].sum()), len(g)
        lo, hi = wilson_interval(k, n)
        rows.append({"bin": int(b) + 1, "n": n, "conf_min": g["conf"].min(), "conf_max": g["conf"].max(),
                     "mean_conf": g["conf"].mean(), "accuracy": k / n, "acc_ci95_low": lo, "acc_ci95_high": hi,
                     "gap_acc_minus_conf": k / n - g["conf"].mean()})
    t = pd.DataFrame(rows)
    ece = float((t["n"] * t["gap_acc_minus_conf"].abs()).sum() / t["n"].sum())
    return t, ece


def auroc_all(frames, n_boot=N_BOOT, seed=0):
    """AUROC (skor tinggi -> prediksi benar) tiap ukuran keyakinan, dengan bootstrap berpasangan
    (baris yang sama di-resample untuk semua ukuran) terhadap svm_raw/margin."""
    keys = [f"{m}/{c}" for m, c in MEASURES]
    corr = {f"{m}/{c}": frames[m]["correct"] for m, c in MEASURES}
    score = {f"{m}/{c}": frames[m][c] for m, c in MEASURES}
    point = {k: roc_auc_score(corr[k], score[k]) for k in keys}
    rng, n = np.random.default_rng(seed), len(next(iter(corr.values())))
    boots = []
    for _ in range(n_boot):
        i = rng.integers(0, n, n)
        if any(corr[k][i].all() or (~corr[k][i]).all() for k in keys):
            continue
        boots.append([roc_auc_score(corr[k][i], score[k][i]) for k in keys])
    B = np.array(boots)
    base = keys.index("svm_raw/margin")
    rows = []
    for j, k in enumerate(keys):
        lo, hi = np.percentile(B[:, j], [2.5, 97.5])
        row = {"model": k.split("/")[0], "measure": k.split("/")[1], "n_wrong": int((~corr[k]).sum()),
               "auroc": point[k], "ci95_low": lo, "ci95_high": hi}
        if j != base:
            d = B[:, j] - B[:, base]
            row.update({"diff_vs_svm_raw_margin": point[k] - point["svm_raw/margin"],
                        "diff_ci95_low": np.percentile(d, 2.5), "diff_ci95_high": np.percentile(d, 97.5)})
        rows.append(row)
    return pd.DataFrame(rows)


def coverage_rows(model, measure, d, taus, fractions=None):
    """d: DataFrame dengan kolom true, pred, correct, <measure>. Pesan dengan skor >= ambang dijawab langsung."""
    n, total_err = len(d), int((~d["correct"]).sum())
    rows = []
    for i, tau in enumerate(taus):
        acc = d[measure] >= tau
        k = int(acc.sum())
        if k == 0:
            continue
        sub, rej = d[acc], d[~acc]
        ok = int(sub["correct"].sum())
        lo, hi = wilson_interval(ok, k)
        present = [lab for lab in LABELS if (sub["true"] == lab).any()]
        rows.append({"model": model, "measure": measure,
                     "reject_fraction_target": fractions[i] if fractions else np.nan,
                     "threshold": tau, "coverage": k / n, "n_accepted": k,
                     "accuracy_accepted": ok / k, "acc_ci95_low": lo, "acc_ci95_high": hi,
                     "macro_f1_accepted": f1_score(sub["true"], sub["pred"], labels=present,
                                                    average="macro", zero_division=0),
                     "errors_in_accepted": k - ok, "n_rejected": int(len(rej)),
                     "errors_rejected": int((~rej["correct"]).sum()),
                     "share_of_errors_rejected": (~rej["correct"]).sum() / total_err if total_err else np.nan,
                     "correct_rejected": int(rej["correct"].sum())})
    return rows


def risk_coverage_curve(d, measure):
    s = d.sort_values(measure, ascending=False, kind="mergesort")
    c = s["correct"].to_numpy().astype(float)
    k = np.arange(1, len(s) + 1)
    return k / len(s), np.cumsum(c) / k


# ------------------------------------------------------ referensi dari hasil sebelumnya
def load_references(cv_dir, score_dir, train):
    ref = {"always_wrong_rows": None, "prev_pred": None, "prev_margin": None, "notes": []}
    p = Path(cv_dir) / "oof_predictions.csv"
    if p.exists():
        o = pd.read_csv(p)
        first = o.drop_duplicates("csv_row")
        txt_mm = sum(train["text"].iloc[int(r) - 2] != t for r, t in zip(first["csv_row"], first["text"]))
        w = o.groupby("csv_row")["correct"].apply(lambda s: bool((~s.astype(bool)).all()))
        ref["always_wrong_rows"] = sorted(int(r) for r in w[w].index)
        ref["prev_pred"] = o[o["config"] == "svm_char_A"].set_index("csv_row")["pred"]
        ref["text_mismatch"] = int(txt_mm)
    else:
        ref["notes"].append(f"{p} tidak ditemukan: pemeriksaan konsistensi CV dan analisis 18 kalimat dilewati.")
    q = Path(score_dir) / "oof_scores.csv"
    if q.exists():
        ref["prev_margin"] = pd.read_csv(q).set_index("csv_row")["margin"]
    else:
        ref["notes"].append(f"{q} tidak ditemukan: pemeriksaan margin Opsi A dilewati.")
    return ref


# --------------------------------------------------------------------------- plot
def save_plots(frames, rel_tables, out):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib tidak terpasang -> gambar dilewati (CSV tetap tersimpan).")
        return
    fig, ax = plt.subplots(figsize=(6, 6))
    ax.plot([0, 1], [0, 1], "--", color="gray", label="kalibrasi sempurna")
    for m, t in rel_tables.items():
        ax.plot(t["mean_conf"], t["accuracy"], "o-", label=m)
    ax.set_xlabel("Keyakinan rata-rata (p_max) per bin"); ax.set_ylabel("Accuracy sebenarnya per bin")
    ax.set_title("Diagram kalibrasi out-of-fold (bin berisi jumlah sampel sama)")
    ax.legend(); fig.tight_layout(); fig.savefig(out / "reliability_diagram.png", dpi=120); plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 5.5))
    for m, c in MEASURES:
        cov, acc = risk_coverage_curve(frames[m]["df"], c)
        ax.plot(cov * 100, acc * 100, label=f"{m} / {c}")
    ax.set_xlabel("Coverage: % pesan yang dijawab langsung"); ax.set_ylabel("Accuracy pada pesan yang dijawab (%)")
    ax.set_title("Coverage vs accuracy (out-of-fold)\nbagian kiri berisi sedikit pesan: berfluktuasi")
    ax.legend(fontsize=8); fig.tight_layout(); fig.savefig(out / "risk_coverage_compare.png", dpi=120); plt.close(fig)


# -------------------------------------------------------------------------- main
def main():
    parser = argparse.ArgumentParser(description="Opsi B: kalibrasi sigmoid svm_char_A (data train saja)")
    parser.add_argument("--train", default="intent_dataset_v1_simple.csv", help="CSV data TRAIN")
    parser.add_argument("--cv-results", default="cv_results", help="folder hasil run_cv.py (opsional)")
    parser.add_argument("--score-analysis", default="score_analysis", help="folder hasil analyze_scores.py (opsional)")
    parser.add_argument("--out", default="calibration_analysis", help="folder output")
    args, _ = parser.parse_known_args()   # aman dijalankan juga dari Colab/Jupyter

    train, train_sha = load_train(args.train)
    X, y_ser = train["text"], train["intent"]
    y = y_ser.to_numpy()
    y_idx = np.array([LABELS.index(t) for t in y])
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    pd.set_option("display.width", 230)
    pd.set_option("display.max_columns", 40)
    pd.set_option("display.max_colwidth", 70)
    ff = lambda v: f"{v:.3f}"

    print(f"Train : {args.train} ({len(train)} baris) | hash sama dengan data CV: YA")
    if len(train) != EXPECTED_TRAIN_ROWS:
        print(f"PERINGATAN: baris train {len(train)}, diharapkan {EXPECTED_TRAIN_ROWS}.")
    print(f"scikit-learn {sklearn.__version__} | pandas {pd.__version__} | numpy {np.__version__}")
    print(f"Fold luar: {N_SPLITS}-fold stratified (random_state={RANDOM_STATE}); fold dalam kalibrasi: {INNER_SPLITS}-fold")
    print("Menghitung skor out-of-fold untuk 3 model ...")

    S, P, fold_of, notes, leak, mismatch = compute_oof(X, y_ser)

    # ---- bangun frame per model ------------------------------------------------------
    frames = {}
    pred_raw = np.array(LABELS)[S.argmax(1)]
    ss = np.sort(S, axis=1)
    frames["svm_raw"] = {"pred": pred_raw, "margin": ss[:, -1] - ss[:, -2], "top_score": ss[:, -1], "P": softmax(S)}
    for m in CAL_MODELS:
        ps = np.sort(P[m], axis=1)
        frames[m] = {"pred": np.array(LABELS)[P[m].argmax(1)], "p_max": ps[:, -1],
                     "p_margin": ps[:, -1] - ps[:, -2], "P": P[m]}
    for m in MODELS:
        f = frames[m]
        f["correct"] = f["pred"] == y
        cols = {"true": y, "pred": f["pred"], "correct": f["correct"]}
        for c in [c for mm, c in MEASURES if mm == m]:
            cols[c] = f[c]
        f["df"] = pd.DataFrame(cols)

    # ---- pemeriksaan keamanan ----------------------------------------------------------
    print("\n=== Pemeriksaan keamanan dan konsistensi ===")
    print(f"Probabilitas terkalibrasi: tiap baris berjumlah 1 -> "
          f"{'YA' if all(np.allclose(P[m].sum(1), 1) for m in CAL_MODELS) else 'TIDAK'} | ada NaN -> "
          f"{'TIDAK' if not any(np.isnan(P[m]).any() for m in CAL_MODELS) and not np.isnan(S).any() else 'YA'}")
    print(f"predict() == argmax(predict_proba) (selisih): ensemble={mismatch['sigmoid_ensemble']}, single={mismatch['sigmoid_single']} (diharapkan 0)")
    print(f"Pemeriksa kebocoran: {leak['pipelines_checked']} pipeline diperiksa; "
          f"n-gram yang hanya ada di data validasi tapi masuk vocabulary = {leak['val_only_ngrams_in_vocab']} (harus 0)")
    print(f"Kontrol positif (TF-IDF sengaja di-fit pada data validasi) terdeteksi = {leak['positive_control_detected']} n-gram (harus > 0)")
    if leak["val_only_ngrams_in_vocab"] != 0 or not leak["positive_control_detected"]:
        print("PERINGATAN: pemeriksaan kebocoran tidak sesuai harapan. Jangan percaya hasil; kirim bagian ini.")
    for m in MODELS:
        print(f"Warning {m}: konvergensi={notes[m]['convergence_warnings']}, lainnya={sorted(notes[m]['other']) or 'tidak ada'}")

    ref = load_references(args.cv_results, args.score_analysis, train)
    consistency = {}
    csv_rows = np.arange(len(train)) + 2
    if ref["prev_pred"] is not None:
        d = int((ref["prev_pred"].reindex(csv_rows).to_numpy() != frames["svm_raw"]["pred"]).sum())
        consistency["raw_pred_mismatch_vs_cv"] = d
        print(f"Prediksi svm_raw == prediksi svm_char_A di CV sebelumnya (beda: {d}): {'YA' if d == 0 else 'TIDAK'} | "
              f"teks cocok train (beda: {ref['text_mismatch']})")
    if ref["prev_margin"] is not None:
        dm = float(np.abs(ref["prev_margin"].reindex(csv_rows).to_numpy() - frames["svm_raw"]["margin"]).max())
        consistency["raw_margin_max_abs_diff_vs_option_a"] = dm
        print(f"Margin svm_raw == margin Opsi A (selisih maks {dm:.2e}; toleransi pembulatan CSV 2e-6): {'YA' if dm <= 2e-6 else 'TIDAK'}")
    for note in ref["notes"]:
        print("CATATAN:", note)

    # ---- 1. Ringkasan model: accuracy, macro-F1, Brier, log-loss, ECE -------------------
    rows, fold_rows, rel_tables, rel_all = [], [], {}, []
    for m in MODELS:
        met, pf = model_metrics(frames[m]["pred"], frames[m]["P"], y, y_idx, fold_of)
        row = {"model": m, "accuracy": met["accuracy"], "macro_f1": met["macro_f1"],
               "accuracy_fold_mean": np.mean([r["accuracy"] for r in pf]), "accuracy_fold_std": np.std([r["accuracy"] for r in pf], ddof=1),
               "macro_f1_fold_mean": np.mean([r["macro_f1"] for r in pf]), "macro_f1_fold_std": np.std([r["macro_f1"] for r in pf], ddof=1),
               "brier_multiclass": met["brier_multiclass"], "log_loss": met["log_loss"],
               "probabilities_are": "softmax mentah (REFERENSI, bukan terkalibrasi)" if m == "svm_raw" else "terkalibrasi sigmoid"}
        if m in CAL_MODELS:
            t, ece = reliability_table(frames[m]["p_max"], frames[m]["correct"])
            rel_tables[m] = t
            row["ece_equal_mass_10bins"] = ece
            rel_all.append(t.assign(model=m, measure="p_max"))
        rows.append(row)
        fold_rows += [dict(model=m, **r) for r in pf]
    comp = pd.DataFrame(rows)
    comp["disagree_with_svm_raw_pred"] = [int((frames[m]["pred"] != frames["svm_raw"]["pred"]).sum()) for m in MODELS]
    print(f"\n=== Perbandingan model (out-of-fold, {len(train)} prediksi) ===")
    print(comp[["model", "accuracy", "macro_f1", "macro_f1_fold_mean", "macro_f1_fold_std", "brier_multiclass",
                "log_loss", "ece_equal_mass_10bins", "disagree_with_svm_raw_pred"]].to_string(index=False, float_format=ff))
    print("Catatan: untuk svm_raw, Brier/log-loss dihitung dari softmax mentah skor SVM sebagai REFERENSI; "
          "itu bukan probabilitas terkalibrasi. 'disagree' = jumlah kalimat yang prediksinya berbeda dari svm_raw.")

    # tabel margin per bin (pembanding "interpretabilitas" margin)
    t_margin, _ = reliability_table(frames["svm_raw"]["margin"], frames["svm_raw"]["correct"])
    rel_all.append(t_margin.assign(model="svm_raw", measure="margin"))
    rel_df = pd.concat(rel_all, ignore_index=True)

    # ---- 2. AUROC ------------------------------------------------------------------------
    auc = auroc_all(frames)
    print("\n=== AUROC: seberapa baik ukuran keyakinan membedakan prediksi benar vs salah ===")
    print(auc.to_string(index=False, float_format=ff))
    print("(diff_* = selisih AUROC terhadap svm_raw/margin, bootstrap berpasangan; interval yang mencakup 0 = tidak dapat dibedakan)")

    # ---- 3. Tabel kalibrasi -----------------------------------------------------------
    for m in CAL_MODELS:
        t, ece = reliability_table(frames[m]["p_max"], frames[m]["correct"])
        print(f"\n=== Tabel kalibrasi {m} (p_max; tiap bin sekitar {len(train) // N_BINS} sampel; ECE = {ece:.3f}) ===")
        print(t[["bin", "n", "conf_min", "conf_max", "mean_conf", "accuracy", "acc_ci95_low", "acc_ci95_high",
                 "gap_acc_minus_conf"]].to_string(index=False, float_format=ff))
    print(f"\n=== Accuracy per bin margin svm_raw (tiap bin sekitar {len(train) // N_BINS} sampel; margin bukan probabilitas) ===")
    print(t_margin[["bin", "n", "conf_min", "conf_max", "accuracy", "acc_ci95_low", "acc_ci95_high"]]
          .rename(columns={"conf_min": "margin_min", "conf_max": "margin_max"}).to_string(index=False, float_format=ff))

    # ---- 4. Coverage vs accuracy -------------------------------------------------------
    cov_rows = []
    for m, c in MEASURES:
        d = frames[m]["df"]
        taus = [float(np.quantile(d[c], rf)) for rf in REJECT_FRACTIONS]
        cov_rows += coverage_rows(m, c, d, taus, REJECT_FRACTIONS)
    cov = pd.DataFrame(cov_rows)
    print("\n=== Coverage vs accuracy (ambang = kuantil; EKSPLORASI, bukan keputusan) ===")
    show = cov[cov["reject_fraction_target"].isin(PRINT_REJECT)][
        ["model", "measure", "reject_fraction_target", "threshold", "n_accepted", "accuracy_accepted",
         "acc_ci95_low", "acc_ci95_high", "errors_in_accepted", "share_of_errors_rejected", "correct_rejected"]]
    print(show.to_string(index=False, float_format=ff))

    # grid ambang probabilitas: apakah angkanya bisa dibaca langsung?
    grid_rows = []
    for m in CAL_MODELS:
        d = frames[m]["df"]
        for tau in PROB_GRID:
            acc = d["p_max"] >= tau
            if acc.sum() == 0:
                continue
            sub = d[acc]
            ok = int(sub["correct"].sum())
            lo, hi = wilson_interval(ok, len(sub))
            grid_rows.append({"model": m, "p_max_threshold": tau, "coverage": len(sub) / len(d), "n_accepted": len(sub),
                              "accuracy_accepted": ok / len(sub), "acc_ci95_low": lo, "acc_ci95_high": hi,
                              "mean_p_max_accepted": sub["p_max"].mean(),
                              "gap_acc_minus_mean_p": ok / len(sub) - sub["p_max"].mean(),
                              "errors_in_accepted": len(sub) - ok})
    grid = pd.DataFrame(grid_rows)
    print("\n=== Ambang p_max yang mudah dibaca (apakah 'p >= 0,9' sungguh berarti ~90% benar?) ===")
    print(grid.to_string(index=False, float_format=ff))

    # ---- 5. 18 kalimat yang selalu salah di CV sebelumnya ---------------------------------
    caught_rows, aw_table = [], None
    aw = ref["always_wrong_rows"]
    if aw is not None:
        print(f"\nKalimat yang salah di SEMUA config CV sebelumnya: {len(aw)} (analisis sebelumnya: {EXPECTED_ALWAYS_WRONG})")
        aw_idx = np.where(np.isin(csv_rows, aw))[0]
        for m, c in MEASURES:
            d = frames[m]["df"]
            for rf in REJECT_FRACTIONS:
                tau = float(np.quantile(d[c], rf))
                wrong_all = np.where(~d["correct"].to_numpy())[0]
                still = np.intersect1d(aw_idx, wrong_all)
                for name, idx in [("semua_kesalahan_model_ini", wrong_all), ("dari_18_yang_masih_salah", still)]:
                    caught_rows.append({"model": m, "measure": c, "reject_fraction_target": rf, "threshold": tau,
                                        "group": name, "n_in_group": int(len(idx)),
                                        "n_rejected": int((d[c].to_numpy()[idx] < tau).sum()),
                                        "share_rejected": float((d[c].to_numpy()[idx] < tau).mean()) if len(idx) else np.nan})
        cc = pd.DataFrame(caught_rows)
        pick = cc[(cc["reject_fraction_target"].isin([0.10, 0.15, 0.20])) & (cc["group"] == "dari_18_yang_masih_salah")]
        print("Berapa dari 18 kalimat itu (yang masih salah pada model tsb) tertangkap fallback:")
        print(pick.pivot_table(index=["model", "measure"], columns="reject_fraction_target", values="n_rejected", aggfunc="first")
              .join(pick.groupby(["model", "measure"])["n_in_group"].first()).to_string())
        aw_table = pd.DataFrame({"csv_row": csv_rows[aw_idx], "text": X.to_numpy()[aw_idx], "true": y[aw_idx],
                                 **{f"pred_{m}": frames[m]["pred"][aw_idx] for m in MODELS},
                                 "margin_svm_raw": frames["svm_raw"]["margin"][aw_idx],
                                 "p_max_ensemble": frames["sigmoid_ensemble"]["p_max"][aw_idx],
                                 "p_max_single": frames["sigmoid_single"]["p_max"][aw_idx]}) \
            .sort_values("margin_svm_raw", ascending=False)
        print(aw_table[["csv_row", "true", "pred_svm_raw", "pred_sigmoid_ensemble", "margin_svm_raw",
                        "p_max_ensemble", "p_max_single"]].to_string(index=False, float_format=ff))

    # ---- Simpan -------------------------------------------------------------------------
    fmt = dict(index=False, float_format="%.6f", encoding="utf-8")
    oof = pd.DataFrame({"csv_row": csv_rows, "fold": fold_of, "text": X.to_numpy(), "true": y})
    for m in MODELS:
        oof[f"pred_{m}"] = frames[m]["pred"]
        oof[f"correct_{m}"] = frames[m]["correct"]
    oof["margin_svm_raw"], oof["top_score_svm_raw"] = frames["svm_raw"]["margin"], frames["svm_raw"]["top_score"]
    for m in CAL_MODELS:
        oof[f"p_max_{m}"], oof[f"p_margin_{m}"] = frames[m]["p_max"], frames[m]["p_margin"]
        for j, lab in enumerate(LABELS):
            oof[f"proba_{m}_{lab}"] = P[m][:, j]
    for j, lab in enumerate(LABELS):
        oof[f"score_svm_raw_{lab}"] = S[:, j]
    oof.to_csv(out / "oof_probabilities.csv", **fmt)
    comp.to_csv(out / "model_comparison.csv", **fmt)
    pd.DataFrame(fold_rows).to_csv(out / "per_fold_metrics.csv", **fmt)
    auc.to_csv(out / "auroc_comparison.csv", **fmt)
    rel_df.to_csv(out / "reliability_table.csv", **fmt)
    cov.to_csv(out / "coverage_quantile.csv", **fmt)
    grid.to_csv(out / "probability_threshold_grid.csv", **fmt)
    if caught_rows:
        pd.DataFrame(caught_rows).to_csv(out / "errors_caught.csv", **fmt)
        aw_table.to_csv(out / "always_wrong_sentences.csv", **fmt)
    save_plots(frames, rel_tables, out)

    here = Path(__file__).resolve().parent
    meta = {"run_at": datetime.now().isoformat(timespec="seconds"),
            "python": platform.python_version(), "platform": platform.platform(),
            "scikit_learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
            "train_file": str(args.train), "train_sha256": train_sha, "n_rows": int(len(train)),
            "base_config": "svm_char_A",
            "outer_cv": {"n_splits": N_SPLITS, "shuffle": True, "random_state": RANDOM_STATE},
            "inner_cv_for_calibration": {"n_splits": INNER_SPLITS, "shuffle": True, "random_state": RANDOM_STATE},
            "calibration": {"method": "sigmoid", "estimator": "Pipeline(TF-IDF char_wb + LinearSVC) lengkap",
                            "variants": {"sigmoid_ensemble": "ensemble=True (utama)", "sigmoid_single": "ensemble=False (pembanding)"}},
            "leak_check": leak, "predict_vs_argmax_proba_mismatch": mismatch, "consistency_with_previous": consistency,
            "warnings": {m: {"convergence": notes[m]["convergence_warnings"], "other": sorted(notes[m]["other"])} for m in MODELS},
            "bootstrap": {"n_boot": N_BOOT, "seed": 0}, "uses_test_data": False,
            "note": "Analisis eksplorasi. Tidak ada ambang produksi atau teks fallback yang ditetapkan.",
            "script_sha256": {nm: sha256(here / nm) for nm in ("calibrate_scores.py", "pipelines.py", "preprocessing.py")}}
    (out / "analysis_metadata.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")

    print(f"\nSelesai. Hasil tersimpan di: {out.resolve()}")
    print("Ingat: ini analisis eksplorasi pada data train. Belum ada ambang produksi atau teks fallback yang ditetapkan.")


if __name__ == "__main__":
    main()