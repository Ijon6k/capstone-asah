"""Modul pipeline pelatihan model klasifikasi intent scikit-learn.

ponytail: pipeline TF-IDF + LinearSVC/LogisticRegression tanpa deep learning berat.
"""

from typing import Any, Dict
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC


def build_pipeline(model_type: str = "linearsvc", random_state: int = 42) -> Pipeline:
    """Bangun Scikit-learn Pipeline dengan TfidfVectorizer dan classifier pilihan."""
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        min_df=1,
        sublinear_tf=True,
    )

    if model_type == "naive_bayes":
        classifier = MultinomialNB()
    elif model_type == "logistic_regression":
        classifier = LogisticRegression(
            max_iter=500,
            class_weight="balanced",
            random_state=random_state,
        )
    elif model_type == "linearsvc":
        classifier = LinearSVC(
            C=1.0,
            class_weight="balanced",
            random_state=random_state,
        )
    else:
        raise ValueError(f"Tipe model '{model_type}' tidak didukung.")

    return Pipeline([
        ("tfidf", vectorizer),
        ("clf", classifier),
    ])


def train_intent_model(
    X_train: Any,
    y_train: Any,
    model_type: str = "linearsvc",
    random_state: int = 42,
) -> Pipeline:
    """Latih pipeline klasifikasi intent pada data latih."""
    pipeline = build_pipeline(model_type=model_type, random_state=random_state)
    pipeline.fit(X_train, y_train)
    return pipeline
