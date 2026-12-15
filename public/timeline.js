import {combine} from './combine.js';
import {classify} from './classify.js';

const sampleRate = 16000;
const windowSize = 5 * sampleRate;
const stride = 4 * sampleRate;

export async function analyze({samples, video, length, source}, useText, progress, signal) {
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
    const clip = samples?.subarray(start, end);
    const hasAudio = clip && (!video || clip.some(value => Math.abs(value) > 0.00001));
    const speech = hasAudio ? await classify(clip, useText, update) : null;
    let face = null;
    let visualReason;
    if (video) {
      update('Checking facial expression…');
      try {
        face = await video.sample(range.start, range.end);
        if (!face) visualReason = 'No clear face detected.';
      } catch (error) {
        signal.throwIfAborted();
        if (!speech) throw error;
        visualReason = 'Facial analysis unavailable.';
      }
    } else if (source === 'both') {
      visualReason = 'Video unavailable. Using speech.';
    }
    const result = {
      mode:speech?.mode ?? 'face',
      text:speech?.text,
      reason:speech?.reason ?? (!speech && source === 'both' ? 'No usable audio.' : undefined),
      visualReason,
      speech:speech?.scores,
      face,
      scores:combine(speech?.scores, face)
    };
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
