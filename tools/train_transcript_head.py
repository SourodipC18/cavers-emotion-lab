"""Fit the browser audio + text head using training annotations and frozen WavLM frame caches."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler, normalize


def load_training(metadata, cache):
    means, texts, labels = [], [], []
    expected = {"model": "microsoft/wavlm-base", "revision": "efa81aae7ff777e464159e0f877d54eac5b84f81",
                "encoder_layers": 4, "duration": 5, "sample_rate": 16000, "schema": 1}
    with (metadata / "train_sent_emo.csv").open() as stream:
        for row in csv.DictReader(stream):
            key = f"dia{row['Dialogue_ID']}_utt{row['Utterance_ID']}"
            path = cache / "train" / f"{key}.npz"
            if not path.exists():
                continue
            with np.load(path, allow_pickle=False) as data:
                record = json.loads(data["metadata"].item())
                if record["clip_id"] != f"train/{key}" or any(
                    record["settings"].get(name) != value for name, value in expected.items()
                ):
                    raise ValueError(f"Cache mismatch for {key}")
                frames = data["frames"]
                if frames.ndim != 2 or frames.shape[1] != 768 or not len(frames) or not np.isfinite(frames).all():
                    raise ValueError(f"Invalid frame cache for {key}")
                means.append(frames.mean(axis=0, dtype=np.float32))
            texts.append(row["Utterance"])
            labels.append(row["Emotion"])
    if len(means) != 9988:
        raise ValueError(f"Expected 9,988 training clips, found {len(means)}")
    return np.stack(means), texts, labels


def train(metadata, cache, output):
    audio, texts, labels = load_training(metadata, cache)
    scaler = StandardScaler().fit(audio)
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)
    words = vectorizer.fit_transform(texts)
    features = hstack([csr_matrix(normalize(scaler.transform(audio))), words])
    head = LogisticRegression(C=4, max_iter=500).fit(features, labels)
    bundle = dict(labels=head.classes_.tolist(), vocabulary=vectorizer.get_feature_names_out().tolist(),
                  idf=vectorizer.idf_.tolist(), mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(),
                  weights=head.coef_.tolist(), bias=head.intercept_.tolist())
    output.write_text(json.dumps(bundle, separators=(",", ":"), allow_nan=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("metadata", "cache", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    args = parser.parse_args()
    train(args.metadata, args.cache, args.output)
