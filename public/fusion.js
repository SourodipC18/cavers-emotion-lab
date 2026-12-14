let headPromise;
async function loadHead() {
  const response = await fetch(new URL('./assets/transcript-head.json', import.meta.url));
  if (!response.ok) throw new Error('Transcript classifier unavailable');
  const head = await response.json();
  head.indices = new Map(head.vocabulary.map((word, i) => [word, i]));
  return head;
}

export async function fusedScores(embedding, transcript, labels) {
  if (!headPromise) headPromise = loadHead().catch(error => { headPromise = null; throw error; });
  const head = await headPromise;
  if (labels.join() !== head.labels.join() || embedding.length !== head.mean.length) {
    throw new Error('Incompatible transcript classifier');
  }
  const tokens = transcript.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || [];
  const counts = new Map();
  function count(term) {
    const index = head.indices.get(term);
    if (index !== undefined) counts.set(index, (counts.get(index) || 0) + 1);
  }
  tokens.forEach((word, i) => {
    count(word);
    if (i) count(tokens[i - 1] + ' ' + word);
  });
  if (!counts.size) return null;
  let textNorm = 0;
  for (const [i, n] of counts) {
    const weight = (1 + Math.log(n)) * head.idf[i];
    counts.set(i, weight);
    textNorm += weight * weight;
  }
  const audio = Float64Array.from(embedding, (x, i) => (x - head.mean[i]) / head.scale[i]);
  const audioNorm = Math.hypot(...audio) || 1;
  const logits = head.weights.map((weights, k) => {
    let value = head.bias[k];
    for (let i = 0; i < audio.length; i++) value += audio[i] * weights[i] / audioNorm;
    for (const [i, weight] of counts) value += weight * weights[audio.length + i] / Math.sqrt(textNorm);
    return value;
  });
  const max = Math.max(...logits);
  const exp = logits.map(x => Math.exp(x - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(sum) || !sum) throw new Error('Invalid combined model output');
  return exp.map(x => x / sum);
}
