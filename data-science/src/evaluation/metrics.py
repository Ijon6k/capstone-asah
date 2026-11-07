"""Modul evaluasi metrik klasifikasi intent.

ponytail: evaluasi standar sklearn macro F1, precision, recall, confusion matrix.
"""

from typing import Any, Dict
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)


def evaluate_intent_model(
    pipeline: Any,
    X_test: Any,
    y_test: Any,
) -> Dict[str, Any]:
    """Hitung metrik performa klasifikasi intent pada set pengujian."""
    y_pred = pipeline.predict(X_test)

    acc = float(accuracy_score(y_test, y_pred))
    macro_precision = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
    macro_recall = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))

    report = classification_report(y_test, y_pred, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_test, y_pred).tolist()

    return {
        "accuracy": acc,
        "macro_precision": macro_precision,
        "macro_recall": macro_recall,
        "macro_f1": macro_f1,
        "classification_report": report,
        "confusion_matrix": cm,
    }
