export async function decodeClip(bytes) {
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes);
  const length = Math.min(80000, decoded.length);
  const samples = new Float32Array(length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const data = decoded.getChannelData(channel);
    for (let i = 0; i < length; i++) samples[i] += data[i] / decoded.numberOfChannels;
  }
  return samples;
}
