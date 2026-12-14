"""Score paired browser predictions against the MELD development annotations."""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

LABELS = ["anger", "disgust", "fear", "joy", "neutral", "sadness", "surprise"]


def metrics(truth, predicted):
    _, recall, f1, support = precision_recall_fscore_support(truth, predicted, labels=LABELS, zero_division=0)
    return {
        "accuracy": float(accuracy_score(truth, predicted)),
        "macro_f1": float(f1.mean()),
        "correct": sum(a == b for a, b in zip(truth, predicted)),
        "per_emotion": {label: {"support": int(n), "recall": float(r), "f1": float(f)}
                        for label, n, r, f in zip(LABELS, support, recall, f1)},
        "confusion_matrix": confusion_matrix(truth, predicted, labels=LABELS).tolist(),
    }


def predict(scores):
    values = np.asarray(scores)
    if values.shape != (7,) or not np.isfinite(values).all() or (values < 0).any() or abs(values.sum() - 1) > .001:
        raise ValueError("Invalid probability vector")
    return LABELS[int(values.argmax())]


def score(metadata, predictions):
    with metadata.open() as stream:
        truth = {f"dia{r['Dialogue_ID']}_utt{r['Utterance_ID']}.mp4": r["Emotion"] for r in csv.DictReader(stream)}
    rows = [json.loads(line) for line in predictions.read_text().splitlines()]
    keys = [r["key"] for r in rows]
    if len(set(keys)) != len(keys) or set(keys) - truth.keys():
        raise ValueError("Duplicate or unknown development clip")
    if len(rows) != 1108 or truth.keys() - set(keys) != {"dia110_utt7.mp4"}:
        raise ValueError("Expected the 1,108 available clips from the 1,109 annotated development utterances")
    y = [truth[key] for key in keys]
    audio, combined = [], []
    for row in rows:
        mode = row["mode"]
        if mode not in ("combined", "fallback"):
            raise ValueError(f"Unknown prediction mode {mode}")
        audio.append(predict(row["audio"] if mode == "combined" else row["scores"]))
        combined.append(predict(row["scores"]))
    return {
        "split": "MELD development", "labels": LABELS, "annotated": len(truth), "scored": len(y),
        "missing_files": sorted(truth.keys() - set(keys)), "mode_counts": dict(Counter(r["mode"] for r in rows)),
        "fallback_causes": dict(Counter(r["reason"] for r in rows if r["mode"] == "fallback")),
        "audio_only": metrics(y, audio), "audio_plus_transcript": metrics(y, combined),
        "always_neutral": metrics(y, ["neutral"] * len(y)),
        "changed_to_correct": sum(a != t and b == t for a, b, t in zip(audio, combined, y)),
        "changed_to_incorrect": sum(a == t and b != t for a, b, t in zip(audio, combined, y)),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("metadata", "predictions", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    args.output.write_text(json.dumps(score(args.metadata, args.predictions), indent=2) + "\n")
