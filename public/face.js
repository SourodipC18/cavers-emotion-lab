import * as ort from './assets/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./assets/', import.meta.url).href;

let models;
function loadModels() {
  if (!models) {
    models = Promise.all(['yunet', 'expression'].map(name =>
      ort.InferenceSession.create(new URL('./assets/' + name + '.onnx', import.meta.url).href,
        {executionProviders: ['wasm']}))).catch(error => {
      models = null;
      throw error;
    });
  }
  return models;
}

function canvas(size) {
  const element = document.createElement('canvas');
  element.width = element.height = size;
  return element.getContext('2d', {willReadFrequently:true});
}

function tensor(ctx, size, normalize) {
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const plane = size * size;
  const data = new Float32Array(3 * plane);
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < plane; i++) {
      data[channel * plane + i] = normalize
        ? pixels[4 * i + channel] / 127.5 - 1
        : pixels[4 * i + 2 - channel];
    }
  }
  return new ort.Tensor('float32', data, [1, 3, size, size]);
}

function detectEyes(output) {
  let best = 0.8;
  let eyes = null;
  for (const stride of [8, 16, 32]) {
    const cols = 320 / stride;
    const cls = output['cls_' + stride].data;
    const obj = output['obj_' + stride].data;
    const points = output['kps_' + stride].data;
    for (let i = 0; i < cls.length; i++) {
      const confidence = Math.sqrt(cls[i] * obj[i]);
      if (!(confidence > best)) continue;
      const coords = Array.from(points.subarray(i * 10, i * 10 + 4), (offset, j) =>
        stride * (offset + (j % 2 ? Math.floor(i / cols) : i % cols)));
      if (Math.hypot(coords[2] - coords[0], coords[3] - coords[1]) < 6) continue;
      best = confidence;
      eyes = coords;
    }
  }
  return eyes;
}

async function expression(video) {
  const [detector, classifier] = await loadModels();
  const frame = canvas(320);
  const ratio = 320 / Math.max(video.videoWidth, video.videoHeight);
  frame.drawImage(video, 0, 0, video.videoWidth * ratio, video.videoHeight * ratio);
  const eyes = detectEyes(await detector.run({input:tensor(frame, 320, false)}));
  if (!eyes) return null;
  // Align the eyes to the 112px MobileFaceNet reference crop.
  const [x, y, rightX, rightY] = eyes;
  const crop = canvas(112);
  crop.translate(38.3, 51.7);
  const scale = 35.2 / Math.hypot(rightX - x, rightY - y);
  crop.scale(scale, scale);
  crop.rotate(-Math.atan2(rightY - y, rightX - x));
  crop.translate(-x, -y);
  crop.drawImage(video, 0, 0, video.videoWidth * ratio, video.videoHeight * ratio);
  const {label} = await classifier.run({data:tensor(crop, 112, true)});
  const max = Math.max(...label.data);
  const weights = Array.from(label.data, value => Math.exp(value - max));
  const sum = weights.reduce((a,b) => a+b, 0);
  if (weights.length !== 7 || !Number.isFinite(sum)) throw new Error('Invalid expression scores');
  return weights.map(value => value / sum);
}

function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 10000);
    function done() {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
      resolve();
    }
    function fail() {
      reject(new Error('Video frame unavailable'));
      done();
    }
    video.addEventListener(event, done);
    video.addEventListener('error', fail);
    signal.addEventListener('abort', fail);
  });
}

export async function openVideo(file, signal) {
  signal.throwIfAborted();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const url = URL.createObjectURL(file);
  function close() {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
  try {
    video.src = url;
    await waitFor(video, 'loadeddata', signal);
    if (!video.videoWidth || !Number.isFinite(video.duration)) throw new Error('No video track');
    return {
      duration:video.duration, close,
      async sample(start, end) {
        signal.throwIfAborted();
        if (start >= video.duration) return null;
        const ready = waitFor(video, 'seeked', signal);
        video.currentTime = (start + Math.min(video.duration, end)) / 2;
        await ready;
        return expression(video);
      }
    };
  } catch (error) {
    close();
    throw error;
  }
}
