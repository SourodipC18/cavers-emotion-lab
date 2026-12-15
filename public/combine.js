export const faceWeight = 0.2;

export function combine(speech, face) {
  if (!face) return speech;
  if (!speech) return face;
  return speech.map((score, i) => score * (1 - faceWeight) + face[i] * faceWeight);
}
