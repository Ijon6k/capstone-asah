"""Artefak .joblib harus bisa dimuat di proses BERSIH dari folder services/ai (seperti di container),
tanpa bergantung pada folder ai-engineering/ maupun state notebook."""
import os
import subprocess
import sys

from conftest import ROOT, needs_models

pytestmark = needs_models


def _clean_env():
    # Proses baru tanpa PYTHONPATH/state lain, tetapi variabel sistem (mis. SystemRoot di Windows) harus tetap ada,
    # kalau tidak `import asyncio` gagal dengan WinError 10106.
    env = {k: v for k, v in os.environ.items() if k.upper() not in ("PYTHONPATH", "PYTHONHOME", "PYTHONSTARTUP")}
    env["PYTHONWARNINGS"] = "ignore"
    return env


def _run(code):
    # Meniru container: WORKDIR berisi paket `app` (uvicorn app.main:app). Proses baru, tanpa state notebook.
    return subprocess.run([sys.executable, "-c", code], cwd=ROOT / "services" / "ai", capture_output=True,
                          text=True, env=_clean_env())


def test_intent_joblib_load_di_proses_bersih():
    code = (f"import joblib;m=joblib.load(r'{ROOT}/models/intent_classifier.joblib');"
            "print(list(m.classes_));print(m.predict(['Tolong cek TKT-7B29E1'])[0])")
    p = _run(code)
    assert p.returncode == 0, p.stderr[-500:]
    assert "service_status" in p.stdout


def test_sentimen_joblib_load_di_proses_bersih():
    code = (f"import joblib;m=joblib.load(r'{ROOT}/models/sentiment_classifier.joblib');"
            "print(m.predict(['Kecewa banget, lama dan mahal'])[0])")
    p = _run(code)
    assert p.returncode == 0, p.stderr[-500:]
    assert "negatif" in p.stdout
