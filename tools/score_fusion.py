"""Pair browser audio and expression outputs by MELD clip ID."""
import argparse
import csv
import json
from pathlib import Path

from score_dev import LABELS, metrics, predict, score


def evaluate(metadata, speech_path, face_path):
    baseline = score(metadata, speech_path)
    speech = {row["key"]: row["scores"] for row in map(json.loads, speech_path.read_text().splitlines())}
    rows = list(map(json.loads, face_path.read_text().splitlines()))
    faces = {row["key"]: row["face"] for row in rows}
    if faces.keys() != speech.keys() or len(rows) != len(faces):
        raise ValueError("Expected one visual result per speech prediction")
    with metadata.open() as stream:
        truth = {f"dia{r['Dialogue_ID']}_utt{r['Utterance_ID']}.mp4": r["Emotion"] for r in csv.DictReader(stream)}
    matched = [key for key in speech if faces[key] is not None]
    combined = {key: predict(values) for key, values in speech.items()}
    for key in matched:
        combined[key] = predict([0.8 * x + 0.2 * y for x, y in zip(speech[key], faces[key])])
    return {
        "split": baseline["split"], "labels": LABELS, "clips": len(speech),
        "faces": len(matched), "speech_fallback": len(speech) - len(matched),
        "speech": baseline["audio_plus_transcript"],
        "combined": metrics([truth[k] for k in speech], list(combined.values())),
        "face_only_detected_subset": metrics([truth[k] for k in matched], [predict(faces[k]) for k in matched]),
        "speech_detected_subset": metrics([truth[k] for k in matched], [predict(speech[k]) for k in matched]),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("metadata", "speech", "faces", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    report = evaluate(args.metadata, args.speech, args.faces)
    args.output.write_text(json.dumps(report, indent=2) + "\n")
    for mode in ("speech", "combined", "face_only_detected_subset", "speech_detected_subset"):
        print(mode, report[mode]["correct"], report[mode]["accuracy"], report[mode]["macro_f1"])
