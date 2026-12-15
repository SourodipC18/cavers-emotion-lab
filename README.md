# CAVERS Emotion Lab

[Open the inference studio](https://cavers-emotion-lab.vercel.app/#studio). Choose the included speech sample, an audio file, or a video. Silent videos can use the facial expression mode. The browser scores speech throughout the clip for anger, disgust, fear, joy, neutral, sadness, and surprise. Inference and English transcription run on your device.

## Using the studio

1. Open the [live studio](https://cavers-emotion-lab.vercel.app/#studio).
2. Select Speech, Speech + face, or Facial expressions only. Speech uses English transcription when enabled.
3. Choose a clip. Leave **Analyze entire clip** checked for a timeline, or clear it for a five-second preview.
4. Select a timeline segment to inspect its scores and play the interval. Download the results as CSV or JSON.

Processing happens in the browser. The first run downloads model files. Video formats supported for audio extraction include MP4, MOV, WebM, AVI and MKV. Facial analysis needs a video track the browser can play. Predictions estimate expressed emotion and can be incorrect.

## Full-video analysis

Choose **Analyze entire clip** for files up to 64 MiB and 10 minutes. Clear the checkbox to score the first five seconds. The browser tries its built-in audio decoder first. If it cannot read the track, a local FFmpeg WebAssembly worker downloads about 31 MiB of code and extracts mono audio at 16 kHz. MP4, MOV, WebM, AVI and MKV files with sound were tested in Chromium. Codec support and available device memory can vary.

For clips longer than five seconds, the timeline advances four seconds at a time. Each window covers up to five seconds, including the final partial window. Select a window to play its audio and inspect all seven scores and any recognized words. **Overall scores** averages the scores by newly covered duration, so the shared second adds no extra weight. **Download JSON** saves timestamps in seconds, label order, scores, transcripts and fallback reasons. **Stop** ends analysis after the current operation.

Choose **Facial expressions only** for browser-playable video, including silent clips. YuNet detects the highest-confidence face at each window midpoint. MobileFaceNet estimates seven expressions from an eye-aligned crop. A missing face leaves the window unscored. The visible face may belong to a listener. The studio does not identify individuals. The benchmark below evaluates short clips. Full-video accuracy has yet to be measured.

## Speech options

- **Audio only** uses the first four WavLM Base layers, pools the speech representation over time, and runs the original seven-class classifier. Its first model download is about 83 MiB.
- **Audio + English transcript** also recognizes words with Vosk small-en-us-0.15. A second classifier combines the same pooled speech representation with word and word-pair features. The studio shows the recognized words. If none are usable or the speech recognizer fails, it displays the audio-only result and the reason. The complete model download is about 130 MiB. For other languages, choose audio only.

Accuracy on conversations outside MELD, other languages, music, and multi-speaker uploads has not been measured.

## Phase 4 · Speech and facial expressions

**Speech + face** combines 80% of the speech scores (including recognized English text when usable) with 20% of the expression scores. Missing faces and unsupported video tracks fall back to speech. For a playable video with no usable sound, the studio uses facial expressions alone. The export includes each component and the final scores. A face in a reaction shot can be unrelated to the speaker.

## Old vs new version comparison

The new default combines speech with an automatic English transcript. It correctly classified **72 more clips** across the same 1,108 MELD development videos. Both versions used the first five seconds of each audio track.

| Metric | Old · audio only | New · audio + transcript | Change |
| --- | ---: | ---: | ---: |
| Accuracy | 38.09% | **44.58%** | +6.50 percentage points |
| Macro-F1 | 0.2288 | **0.2647** | +0.0359 |
| Correct predictions | 422 | **494** | +72 |
| First model download | ~83 MiB | ~130 MiB | ~47 MiB more |

Changes use unrounded scores. Macro-F1 gives each emotion equal weight. The new version corrected 173 previous errors and introduced 101 new ones. It used recognized words on 945 clips and automatically fell back to audio alone on 163.

### Correct predictions by emotion

| Emotion | Clips | Old | New | Change |
| --- | ---: | ---: | ---: | ---: |
| Anger | 153 | 45 | 49 | +4 |
| Disgust | 22 | 2 | 0 | -2 |
| Fear | 40 | 3 | 2 | -1 |
| Joy | 163 | 22 | 49 | +27 |
| Neutral | 469 | 303 | 338 | +35 |
| Sadness | 111 | 13 | 14 | +1 |
| Surprise | 150 | 34 | 42 | +8 |

Neutral and joy accounted for the largest gains. Fear and disgust remain weak, with only 2 of 40 fear clips and 0 of 22 disgust clips identified correctly.

To compare both versions on your own clip, run it once with **Use English transcript** selected, then clear the checkbox and choose the same clip again. The studio displays the recognized words and flags any fallback.

[View the live comparison](https://cavers-emotion-lab.vercel.app/#results) · [Compare the two releases on GitHub](https://github.com/SourodipC18/cavers-emotion-lab/compare/29d7e72...5682aa4)

## Evaluation

Single-page latency on an 8 GB Apple M1 in headless Chromium was **2.63 seconds median** and **7.65 seconds at the 95th percentile** over 124 warm development clips. Timing covers MP4 audio decoding, WavLM, transcription, and scoring. It excludes file reading, the initial model download, and model initialization.

The [browser development report](public/benchmarks/audio-transcript-dev.json) pairs both predictions on the same original MELD development MP4s using the same browser audio decoder and five-second cutoff as the studio. The combined-mode result includes clips that used the automatic audio fallback. The report includes per-emotion scores and confusion matrices in true-label row order. The [frozen Python release](https://github.com/Divyanshu-Mathur/Project-1-Community-Audio-Visual-Emotion-Recognition-System#final-meld-test-results) has a separate official test result of 44.46% accuracy and 0.2153 macro-F1 on 2,598 scored clips. The transcript model's official test performance is unmeasured.

## Run locally

Serve the static site with `python3 -m http.server 8768 --bind 127.0.0.1 --directory public` and open <http://127.0.0.1:8768/>. Vercel serves the same directory without a build step. The bundled audio, runtime, and speech model credits are in [software credits](public/assets/licenses.txt) and the site footer.

## Reproduce the classifier and comparison

The transcript classifier was fit on the 9,988 available MELD training utterances, with the annotated training text and Phase 3 WavLM speech caches. Standardization and the word vocabulary are fitted on training inputs. Each feature block is L2-normalized. The multinomial logistic classifier uses C=4. In development and on the live site, only automatically recognized English words from the first five seconds are available.

1. Prepare the annotation CSV and Phase 3 WavLM frame caches following the [training repository](https://github.com/Divyanshu-Mathur/Project-1-Community-Audio-Visual-Emotion-Recognition-System). Use its speech requirements for the Python commands.
2. Fit and export the text and audio classifier.

   ```sh
   python tools/train_transcript_head.py --metadata /path/to/annotations \
     --cache /path/to/embeddings/speech --output public/assets/transcript-head.json
   ```

3. Start the local site. Install the evaluation dependency and point `CAVERS_BROWSER` at a compatible Chromium executable. Supply the official development MP4 directory. The evaluator handles files locally and resumes from an existing JSONL. Use a fresh predictions file for each model version.

   ```sh
   npm install --prefix tools
   node tools/evaluate_dev.mjs http://127.0.0.1:8768/ /path/to/dev_splits_complete dev-predictions.jsonl
   python tools/score_dev.py --metadata /path/to/dev_sent_emo.csv \
     --predictions dev-predictions.jsonl --output public/benchmarks/audio-transcript-dev.json
   ```

For a studio smoke test, run `node tools/check_studio.mjs http://127.0.0.1:8768/ /path/to/english-speech.mp4` after installing the evaluation dependency. The checks exercise the sample, optional MP4 input, audio parity, silence, invalid media, and a failed speech-model download.

## Phase 5 · Timeline and reports

The colored strip shows the top prediction for each window in chronological order. Select a segment or its timestamp to inspect the seven scores, play the interval and compare the speech and face labels when both contributed. The legend counts windows, including unscored ones. The overall label comes from duration-weighted scores.

Download CSV for window times, top labels, speech modes, face availability and final scores. JSON also includes recognized words, source scores and fallback reasons. Both formats work for a single window.

## Phase 6 · Accuracy validation

The browser comparison pairs the existing speech predictions with a new midpoint frame from each of the same 1,108 MELD development clips. Each input covers at most five seconds.

| Mode | Scored clips | Correct | Accuracy | Macro-F1 |
| --- | ---: | ---: | ---: | ---: |
| Speech with English transcription | 1,108 | 494 | 44.58% | 0.2647 |
| Speech + face | 1,108 | 493 | 44.49% | 0.2714 |
| Speech on the detected-face subset | 992 | 446 | 44.96% | 0.2654 |
| Face only on that subset | 992 | 272 | 27.42% | 0.1602 |

Speech + face used the speech prediction alone for 116 windows without a clear face. The small macro-F1 improvement came with one fewer correct prediction. Speech with English transcription stays selected by default. These labels describe the speaking character, who can be off screen. The face-only numbers measure agreement with those labels. Accuracy on long videos and the official test split remains unmeasured for the combined model.

After generating the speech predictions in the evaluation instructions, use a separate output file for facial scores. The comparison rejects missing, duplicate and mismatched clip IDs.

```sh
CAVERS_FACES=1 node tools/evaluate_dev.mjs http://127.0.0.1:8768/ /path/to/dev_splits_complete faces.jsonl
python tools/score_fusion.py --metadata /path/to/dev_sent_emo.csv --speech dev-predictions.jsonl --faces faces.jsonl --output public/benchmarks/fusion-dev.json
```

[View the full comparison and confusion matrices](public/benchmarks/fusion-dev.json).
