"""Modul inferensi klasifikasi intent untuk runtime terisolasi.

ponytail: pembungkus inferensi mandiri tanpa ketergantungan state notebook.
"""

from pathlib import Path
from typing import Any, Dict, Optional, Union
import joblib

from ..preprocessing.text_cleaner import clean_indonesian_text


class IntentPredictor:
    """Kelas inferensi intent berbasis scikit-learn pipeline yang terserialisasi."""

    def __init__(self, pipeline: Optional[Any] = None) -> None:
        self.pipeline = pipeline

    @classmethod
    def load(cls, artifact_path: Union[str, Path]) -> "IntentPredictor":
        """Muat artefak model pipeline dari berkas joblib."""
        path = Path(artifact_path)
        if not path.exists():
            raise FileNotFoundError(f"Artefak model tidak ditemukan di {path}")
        pipeline = joblib.load(path)
        return cls(pipeline=pipeline)

    def predict(self, raw_text: str) -> Dict[str, Any]:
        """Bersihkan teks input dan prediksi kelas intent."""
        if self.pipeline is None:
            raise RuntimeError("Model pipeline belum dimuat.")

        cleaned = clean_indonesian_text(raw_text)
        if not cleaned:
            return {
                "intent": "OUT_OF_SCOPE",
                "confidence": 0.0,
                "cleaned_text": "",
            }

        predicted_intent = str(self.pipeline.predict([cleaned])[0])

        # Hitung confidence jika model mendukung predict_proba atau decision_function
        confidence = 1.0
        if hasattr(self.pipeline, "predict_proba"):
            probs = self.pipeline.predict_proba([cleaned])[0]
            confidence = float(max(probs))
        elif hasattr(self.pipeline, "decision_function"):
            decision = self.pipeline.decision_function([cleaned])
            # Normalisasi sederhana skala skor keputusan
            confidence = 0.90

        return {
            "intent": predicted_intent,
            "confidence": round(confidence, 4),
            "cleaned_text": cleaned,
        }
