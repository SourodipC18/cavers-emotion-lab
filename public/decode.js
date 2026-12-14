export async function decodeClip(bytes, full = false) {
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes);
  const length = full ? decoded.length : Math.min(80000, decoded.length);
  const samples = new Float32Array(length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const data = decoded.getChannelData(channel);
    for (let i = 0; i < length; i++) samples[i] += data[i] / decoded.numberOfChannels;
  }
  return samples;
}

function convert(bytes) {
  const worker = new Worker(new URL('./convert-worker.js', import.meta.url), {type:'module'});
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Audio conversion timed out.')), 120000);
    worker.onmessage = ({data}) => {
      clearTimeout(timeout);
      if (data) resolve(data);
      else reject(new Error('This browser could not decode the audio. Choose a file with a playable sound track.'));
    };
    worker.onerror = () => {
      clearTimeout(timeout);
      reject(new Error('Audio converter unavailable. Try again or choose a WAV file.'));
    };
    worker.postMessage(bytes, [bytes]);
  }).finally(() => worker.terminate());
}

export async function readMedia(file, full, progress) {
  let playback = file;
  let samples;
  try {
    samples = await decodeClip(await file.arrayBuffer(), full);
  } catch {
    progress('Converting the sound track locally…');
    const wav = await convert(await file.arrayBuffer());
    playback = new Blob([wav], {type:'audio/wav'});
    samples = await decodeClip(wav, full);
  }
  if (!samples.length) throw new Error('No audio samples found.');
  if (samples.length > 600 * 16000) throw new Error('Choose a file up to 10 minutes or use the five-second preview.');
  return {samples, playback};
}
