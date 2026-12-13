# CAVERS Emotion Lab

[Open the live demo](https://cavers-emotion-lab.vercel.app). Choose the included speech sample or a browser-decodable audio file or MP4 with sound. The browser scores up to five seconds of speech on the device and displays seven emotion probabilities. The first run downloads about 83 MiB of assets.

The static site in `public/` includes the trained four-layer WavLM audio model and classifier exported for ONNX Runtime Web. The benchmark displayed on the page describes the frozen Python release. The Python release also supports video fallback. See the [training and evaluation repository](https://github.com/Divyanshu-Mathur/Project-1-Community-Audio-Visual-Emotion-Recognition-System).

To run locally, use `python3 -m http.server 8768 --directory public` and open http://localhost:8768. Vercel serves the same static directory without a build step. Sample and software credits are included on the site.
