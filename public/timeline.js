import {classify} from './classify.js';

const sampleRate = 16000;
const windowSize = 5 * sampleRate;
const stride = 4 * sampleRate;

export async function analyze(samples, useText, progress, signal) {
  const count = 1 + Math.max(0, Math.ceil((samples.length - windowSize) / stride));
  const windows = [];
  const totals = Array(7).fill(0);
  let previousEnd = 0;
  for (let index = 0; index < count; index++) {
    signal.throwIfAborted();
    const start = index * stride;
    const end = Math.min(samples.length, start + windowSize);
    const update = message => progress('Window ' + (index + 1) + ' of ' + count + ' · ' + message);
    const result = await classify(samples.subarray(start, end), useText, update);
    signal.throwIfAborted();
    const {scores, mode, text, reason} = result;
    windows.push({start: start / sampleRate, end: end / sampleRate, scores, mode, text, reason});
    // Only the newly covered duration contributes to the overall average.
    scores.forEach((value, i) => { totals[i] += value * (end - previousEnd); });
    previousEnd = end;
    if (index + 1 < count) await new Promise(resolve => setTimeout(resolve, 60));
  }
  return {scores: totals.map(value => value / samples.length), windows};
}
