import * as ort from './assets/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./assets/', import.meta.url).href;
let sessionPromise;
async function load(progress) {
  const base = new URL('./assets/', import.meta.url);
  const manifest = await (await fetch(new URL('model.json',base))).json();
  const bytes = new Uint8Array(manifest.bytes);
  let offset = 0;
  for (const name of manifest.chunks) {
    const response = await fetch(new URL(name,base));
    if (!response.ok) throw new Error('Model download failed. Try again.');
    const chunk = new Uint8Array(await response.arrayBuffer());
    bytes.set(chunk,offset); offset += chunk.length;
    progress('Loading audio model · '+ Math.round(offset/manifest.bytes*100)+'%');
  }
  if(offset !== bytes.length) throw new Error('Incomplete model download.');
  progress('Preparing inference…');
  return ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
}
export async function infer(samples,progress){
  if (!sessionPromise) sessionPromise=load(progress).catch(e=>{sessionPromise=null;throw e;});
  const session=await sessionPromise;
  const n=Math.min(80000,samples.length);
  if (!n) throw new Error('No decodable audio samples.');
  const size=Math.ceil(n/8000)*8000;
  const wave=new Float32Array(size),mask=new BigInt64Array(size);
  let mean=0,variance=0;
  for(let i=0;i<n;i++) mean+=samples[i];
  mean/=n;
  for(let i=0;i<n;i++) variance+=(samples[i]-mean)**2;
  const scale=Math.sqrt(variance/n+1e-7);
  for(let i=0;i<n;i++) wave[i]=(samples[i]-mean)/scale;
  mask.fill(1n,0,Math.max(n,400));
  progress('Scoring speech…');
  const result=await session.run({wave:new ort.Tensor('float32',wave,[1,size]),mask:new ort.Tensor('int64',mask,[1,size])});
  const scores=Array.from(result.scores.data);
  if(scores.length!==7 || scores.some(x=>!Number.isFinite(x)) || Math.abs(scores.reduce((a,b)=>a+b,0)-1)>0.001) throw new Error('Invalid model output.');
  return {scores, embedding: result["/Div_7_output_0"].data};
}
