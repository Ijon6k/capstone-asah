from functools import partial

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from preprocessing import preprocess_text

RANDOM_STATE = 42


def build_pipeline(classifier="lr", features="word", keep_question_mark=False):
    """Bangun satu Pipeline: preprocessing + TF-IDF + classifier.

    classifier        : "lr" (LogisticRegression) atau "svm" (LinearSVC)
    features          : "word" (kata 1-2 gram) atau "char" (karakter 2-5 gram)
    keep_question_mark: False = Varian A, True = Varian B
    """
    # Preprocessing dijalankan DI DALAM TfidfVectorizer lewat argumen `preprocessor`.
    # Fungsinya stateless, jadi tidak ada informasi yang bocor antar-fold.
    prep = partial(preprocess_text, keep_question_mark=keep_question_mark)

    if features == "word":
        # token_pattern diubah agar angka satu digit ("jam 5") tidak dibuang;
        # bawaan sklearn hanya menyimpan token minimal 2 karakter.
        tfidf = TfidfVectorizer(preprocessor=prep, analyzer="word",
                                ngram_range=(1, 2), token_pattern=r"(?u)\b\w+\b",
                                sublinear_tf=True)
    elif features == "char":
        tfidf = TfidfVectorizer(preprocessor=prep, analyzer="char_wb",
                                ngram_range=(2, 5), sublinear_tf=True)
    else:
        raise ValueError("features harus 'word' atau 'char'")

    if classifier == "lr":
        clf = LogisticRegression(max_iter=1000, random_state=RANDOM_STATE)
    elif classifier == "svm":
        clf = LinearSVC(random_state=RANDOM_STATE)
    else:
        raise ValueError("classifier harus 'lr' atau 'svm'")

    return Pipeline([("tfidf", tfidf), ("clf", clf)])
