import {classify} from './classify.js';

const sampleRate = 16000;
const windowSize = 5 * sampleRate;
const stride = 4 * sampleRate;

export async function analyze({samples, video, length}, useText, progress, signal) {
  const count = 1 + Math.max(0, Math.ceil((length - windowSize) / stride));
  const windows = [];
  const totals = Array(7).fill(0);
  let covered = 0;
  let previousEnd = 0;
  for (let index = 0; index < count; index++) {
    signal.throwIfAborted();
    const start = index * stride;
    const end = Math.min(length, start + windowSize);
    const update = message => progress('Window ' + (index + 1) + ' of ' + count + ' · ' + message);
    const range = {start:start / sampleRate, end:end / sampleRate};
    let result;
    if (samples) {
      result = await classify(samples.subarray(start, end), useText, update);
    } else {
      update('Checking facial expression…');
      const face = await video.sample(range.start, range.end);
      result = {mode:'face', scores:face, reason:face ? undefined : 'No clear face detected.'};
    }
    signal.throwIfAborted();
    windows.push({...range, ...result});
    if (result.scores) {
      const weight = end - Math.max(start, previousEnd);
      result.scores.forEach((value, i) => { totals[i] += value * weight; });
      covered += weight;
      previousEnd = end;
    }
    if (index + 1 < count) await new Promise(resolve => setTimeout(resolve, 60));
  }
  return {scores:covered ? totals.map(value => value / covered) : null, windows};
}
