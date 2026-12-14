# Model AI

Model chatbot Codeva ServiceHub, dilatih tim AE dengan scikit-learn. Detail data dan evaluasi: [`ai-engineering/README.md`](../ai-engineering/README.md).

## Unduh

Google Drive: [Folder model di Google Drive](https://drive.google.com/drive/folders/1H3mW2Pzzy3cr0SWf0Yky0xI0Jjw7WQMS?usp=sharing) (akses: `capstone@student.devacademy.id`)

Letakkan di folder ini:

```
models/
├── intent_classifier.joblib     # intent 5 label, untuk routing chat
└── sentiment_classifier.joblib  # sentimen positif/negatif untuk komplain
```

## Memuat model

Butuh scikit-learn 1.6.1. Jalankan dari `services/ai` (model intent memakai preprocessing dari folder itu):

```bash
cd services/ai
pip install -r requirements.txt
python -c "import joblib; m = joblib.load('../../models/intent_classifier.joblib'); print(m.predict(['garansi berapa lama?']))"
```

Di aplikasi, model dimuat otomatis oleh container `codeva_ai`.
