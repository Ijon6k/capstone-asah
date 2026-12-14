import pytest

from app.ml.preprocessing import preprocess_text


@pytest.mark.parametrize("text", [
    "Tolong cek SRV-0930, udah sampai tahap mana?",
    "status TKT-7B29E1 dong",
    "BKG-20261105-0012 udah jadi?",
    "cek srv-2026-0042",
])
def test_semua_format_nomor_menjadi_satu_token(text):
    assert "kodeservis" in preprocess_text(text).split()


def test_kata_biasa_tidak_disalahartikan_sebagai_kode():
    assert "kodeservis" not in preprocess_text("kode tkt itu apa").split()
    assert "kodeservis" not in preprocess_text("bkg abc tanpa angka").split()


def test_slang_dan_tanda_baca():
    assert preprocess_text("Laptop gue udah kelar blm?!") == "laptop saya sudah kelar belum"
