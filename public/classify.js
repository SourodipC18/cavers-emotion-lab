import {infer} from './engine.js';
import {fusedScores} from './fusion.js';
import {transcribe} from './asr.js';

const labels = ['anger','disgust','fear','joy','neutral','sadness','surprise'];
export async function classify(samples, useText, progress) {
  const {scores, embedding} = await infer(samples, progress);
  if (!useText) return {scores, mode:'audio'};
  try {
    progress('Transcribing the first five seconds…');
    const text = await transcribe(samples);
    const combined = text && await fusedScores(embedding, text, labels);
    if (combined) return {scores:combined, audio:scores, text, mode:'combined'};
    return {scores, text, mode:'fallback', reason:'No recognized words usable by the classifier.'};
  } catch {
    return {scores, mode:'fallback', reason:'Transcription or text scoring unavailable.'};
  }
}
