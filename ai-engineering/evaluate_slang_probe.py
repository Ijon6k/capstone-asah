"""
evaluate_slang_probe.py - uji ketahanan model intent pada bahasa gaul/singkatan/typo (analisis kesalahan).

Set `data/intent_slang_probe.csv` (23 kalimat) ditulis TERPISAH dari data latih dan TIDAK ikut dilatih.
Dipakai sebelum dan sesudah penambahan data gaul (intent_v2) untuk melihat apakah model benar-benar membaik.
Catatan: jumlahnya kecil dan ditulis oleh pembuat model yang sama -> indikatif, bukan bukti performa nyata.

    python ai-engineering/evaluate_slang_probe.py <tag>      # tag: sebelum | sesudah
"""
import sys
import warnings
from pathlib import Path

import joblib
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "ai"))
warnings.filterwarnings("ignore")

tag = sys.argv[1] if len(sys.argv) > 1 else "sesudah"
model = joblib.load(ROOT / "models" / "intent_classifier.joblib")
df = pd.read_csv(ROOT / "ai-engineering/data/intent_slang_probe.csv")
proba = model.predict_proba(df["text"].to_numpy())
df["prediksi"] = [model.classes_[i] for i in proba.argmax(1)]
df["confidence"] = proba.max(1).round(4)
df["benar"] = df["prediksi"] == df["intent"]
out = ROOT / "ai-engineering/hasil" / f"slang_probe_{tag}.csv"
df.to_csv(out, index=False)
print(f"[{tag}] benar {int(df.benar.sum())}/{len(df)} ({df.benar.mean():.0%})  -> {out.name}")
for _, r in df[~df.benar].iterrows():
    print(f"  SALAH: {r.text}  | seharusnya {r.intent}, diprediksi {r.prediksi} ({r.confidence})")
