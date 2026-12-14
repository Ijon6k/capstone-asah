import os
import time
from typing import Dict, Any, List, Optional
import joblib

# Daftar label model intent buatan AE (urutan = classes_ scikit-learn, alfabetis).
INTENT_LABELS = ["complaint", "other", "service_information", "service_status", "technician_availability"]


class ModelManager:
    _instance: Optional["ModelManager"] = None

    def __init__(self):
        self.intent_model = None
        self.intent_model_mtime = 0
        self.intent_model_error: Optional[str] = None
        self.sentiment_model = None
        self.sentiment_model_mtime = 0
        self.models_dir = os.getenv("MODELS_DIR", "/app/models")

    @classmethod
    def get_instance(cls) -> "ModelManager":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def get_file_info(self, filename: str) -> Dict[str, Any]:
        filepath = os.path.join(self.models_dir, filename)
        exists = os.path.isfile(filepath)
        if not exists:
            return {
                "filename": filename,
                "filepath": filepath,
                "present": False,
                "size_bytes": 0,
                "size_formatted": "0 KB",
                "modified_at": None,
            }
        stat = os.stat(filepath)
        size_kb = round(stat.st_size / 1024, 1)
        mtime_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(stat.st_mtime))
        return {
            "filename": filename,
            "filepath": filepath,
            "present": True,
            "size_bytes": stat.st_size,
            "size_formatted": f"{size_kb} KB",
            "modified_at": mtime_iso,
        }

    def load_intent_model(self):
        info = self.get_file_info("intent_classifier.joblib")
        if not info["present"]:
            self.intent_model = None
            self.intent_model_mtime = 0
            self.intent_model_error = None
            return None

        try:
            mtime = os.path.getmtime(info["filepath"])
            if mtime != self.intent_model_mtime:
                model = joblib.load(info["filepath"])
                self.intent_model_mtime = mtime
                labels = sorted(str(c) for c in getattr(model, "classes_", []))
                if labels != sorted(INTENT_LABELS):
                    # Mis. model 6 kelas bernama sama menimpa model AE: tolak, jangan dipakai diam-diam.
                    self.intent_model = None
                    self.intent_model_error = f"Label model tidak cocok: {labels}. Yang dibutuhkan: {INTENT_LABELS}"
                    print(f"[ModelManager] {self.intent_model_error}")
                else:
                    self.intent_model = model
                    self.intent_model_error = None
                    print(f"[ModelManager] Model intent dimuat dari {info['filepath']} ({info['size_formatted']})")
            return self.intent_model
        except Exception as e:
            print(f"[ModelManager] Gagal memuat intent model: {e}")
            self.intent_model = None
            return None

    def predict_intent(self, text: str) -> Dict[str, Any]:
        """Klasifikasi intent. Mengembalikan label, confidence (probabilitas terkalibrasi), dan
        probabilitas tiap kelas. Dipakai oleh assistant.py untuk MENGARAHKAN alur percakapan."""
        model = self.load_intent_model()
        if model is None:
            return {
                "success": False,
                "error": self.intent_model_error
                or "Model intent_classifier.joblib belum dimuat atau berkas tidak ditemukan di /app/models",
                "intent": "UNKNOWN",
                "confidence": 0.0,
                "probabilities": {},
                "classes": [],
                "inference_time_ms": 0,
            }

        start_time = time.time()
        try:
            classes = [str(c) for c in getattr(model, "classes_", [])]
            if hasattr(model, "predict_proba"):
                proba = model.predict_proba([text])[0]
                best = int(proba.argmax())
                prediction, confidence = classes[best], float(proba[best])
                probabilities = {c: round(float(p), 4) for c, p in zip(classes, proba)}
            else:  # model tanpa probabilitas (mis. pipeline lama): confidence tidak tersedia
                prediction = str(model.predict([text])[0])
                confidence, probabilities = 1.0, {}
            elapsed_ms = round((time.time() - start_time) * 1000, 2)
            return {
                "success": True,
                "text": text,
                "intent": prediction,
                "confidence": round(confidence, 4),
                "probabilities": probabilities,
                "classes": classes,
                "inference_time_ms": elapsed_ms,
            }
        except Exception as err:
            return {
                "success": False,
                "error": f"Galat inferensi model: {err}",
                "intent": "UNKNOWN",
                "confidence": 0.0,
                "probabilities": {},
                "classes": [],
                "inference_time_ms": 0,
            }

    def load_sentiment_model(self):
        path = os.path.join(self.models_dir, "sentiment_classifier.joblib")
        if not os.path.isfile(path):
            self.sentiment_model = None
            return None
        try:
            mtime = os.path.getmtime(path)
            if self.sentiment_model is None or mtime != self.sentiment_model_mtime:
                self.sentiment_model = joblib.load(path)
                self.sentiment_model_mtime = mtime
                print(f"[ModelManager] Model sentimen dimuat dari {path}")
            return self.sentiment_model
        except Exception as e:
            print(f"[ModelManager] Gagal memuat model sentimen: {e}")
            self.sentiment_model = None
            return None

    def predict_sentiment(self, text: str) -> Dict[str, Any]:
        """Sentimen positif/negatif (model EKSPERIMENTAL, dilatih pada data sintetis)."""
        model = self.load_sentiment_model()
        if model is None:
            return {"success": False, "error": "Model sentiment_classifier.joblib belum dimuat",
                    "sentiment": "UNKNOWN", "confidence": 0.0, "probabilities": {}}
        try:
            classes = [str(c) for c in model.classes_]
            proba = model.predict_proba([text])[0]
            best = int(proba.argmax())
            return {"success": True, "sentiment": classes[best], "confidence": round(float(proba[best]), 4),
                    "probabilities": {c: round(float(p), 4) for c, p in zip(classes, proba)}}
        except Exception as err:
            return {"success": False, "error": f"Galat inferensi model sentimen: {err}",
                    "sentiment": "UNKNOWN", "confidence": 0.0, "probabilities": {}}

    def get_all_status(self) -> Dict[str, Any]:
        intent_info = self.get_file_info("intent_classifier.joblib")
        dur_info = self.get_file_info("service_duration_model.joblib")
        dem_info = self.get_file_info("service_demand_model.joblib")
        sp_info = self.get_file_info("sparepart_demand_model.joblib")

        intent_model = self.load_intent_model()
        intent_ready = intent_model is not None

        sent_info = self.get_file_info("sentiment_classifier.joblib")
        sent_ready = self.load_sentiment_model() is not None

        return {
            "sentiment_classifier": {
                "model_name": "sentiment_classifier",
                "display_name": "Klasifikasi Sentimen Ulasan (eksperimental)",
                "status": "READY" if sent_ready else "NOT_DEPLOYED",
                "file_present": sent_info["present"],
                "file_size": sent_info["size_formatted"],
                "modified_at": sent_info["modified_at"],
                "loaded_in_memory": sent_ready,
                "classes": ["negatif", "positif"],
                "status_note": "Dilatih pada data sintetis tulisan tangan; hanya indikatif.",
            },
            "intent_classifier": {
                "model_name": "intent_classifier",
                "display_name": "Klasifikasi Maksud Pelanggan (Intent Classifier)",
                "status": "READY" if intent_ready else "NOT_DEPLOYED",
                "file_present": intent_info["present"],
                "file_size": intent_info["size_formatted"],
                "modified_at": intent_info["modified_at"],
                "loaded_in_memory": intent_ready,
                "algorithm": "TF-IDF char n-gram + Logistic Regression terkalibrasi (sigmoid)",
                "classes": [str(c) for c in getattr(intent_model, "classes_", [])]
                if intent_ready
                else INTENT_LABELS,
                "metrics": {"cv_macro_f1": 0.926, "nested_cv_macro_f1": 0.919, "test_accuracy_n25": 1.0},
                "status_note": "Model aktif di memori untuk inferensi intent obrolan."
                if intent_ready
                else self.intent_model_error or "Berkas intent_classifier.joblib belum diunggah ke folder models/.",
            },
            "service_duration_model": {
                "model_name": "service_duration_model",
                "display_name": "Prediksi Durasi Servis",
                "status": "READY" if dur_info["present"] else "NOT_DEPLOYED",
                "file_present": dur_info["present"],
                "file_size": dur_info["size_formatted"],
                "modified_at": dur_info["modified_at"],
                "loaded_in_memory": False,
                "algorithm": "GradientBoostingRegressor",
                "active_strategy": "DETERMINISTIC_SLA",
                "status_note": "Model regresi belum diunggah. Sistem aktif menggunakan katalog durasi standar layanan (SLA resmi).",
            },
            "service_demand_model": {
                "model_name": "service_demand_model",
                "display_name": "Peramalan Permintaan Servis",
                "status": "READY" if dem_info["present"] else "NOT_DEPLOYED",
                "file_present": dem_info["present"],
                "file_size": dem_info["size_formatted"],
                "modified_at": dem_info["modified_at"],
                "loaded_in_memory": False,
                "algorithm": "HistGradientBoosting / SARIMAX",
                "status_note": "Berkas model belum diunggah. Menunggu data transaksi historis untuk proses pelatihan.",
            },
            "sparepart_demand_model": {
                "model_name": "sparepart_demand_model",
                "display_name": "Peramalan Kebutuhan Suku Cadang",
                "status": "READY" if sp_info["present"] else "NOT_DEPLOYED",
                "file_present": sp_info["present"],
                "file_size": sp_info["size_formatted"],
                "modified_at": sp_info["modified_at"],
                "loaded_in_memory": False,
                "algorithm": "RandomForestRegressor",
                "status_note": "Berkas model belum diunggah. Menunggu data mutasi inventori suku cadang untuk proses pelatihan.",
            },
        }


model_manager = ModelManager.get_instance()
