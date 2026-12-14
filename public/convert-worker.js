import createFFmpegCore from './assets/ffmpeg-core.js';

self.onmessage = async ({data}) => {
  try {
    const core = await createFFmpegCore();
    core.FS.writeFile('input', new Uint8Array(data));
    const code = core.exec('-protocol_whitelist', 'file', '-i', 'input', '-map', '0:a:0',
      '-vn', '-t', '601', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', 'speech.wav');
    if (code !== 0) throw new Error('No audio');
    const wav = core.FS.readFile('speech.wav');
    self.postMessage(wav.buffer, [wav.buffer]);
  } catch {
    self.postMessage(null);
  }
};
