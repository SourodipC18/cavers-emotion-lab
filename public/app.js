const $=id=>document.getElementById(id);
const labels=['anger','disgust','fear','joy','neutral','sadness','surprise'];
const stats=[[343,28.28,.3374],[67,1.49,.0174],[50,0,0],[400,16.5,.1910],[1252,73.56,.6352],[208,8.17,.1118],[278,19.06,.2146]];
for(let i=0;i<labels.length;i++){
  const tr=$('metrics').insertRow();
  [labels[i],stats[i][0],stats[i][1].toFixed(2)+'%',stats[i][2].toFixed(4)].forEach(x=>tr.insertCell().textContent=x);
}
const rows=labels.map(label=>{
  const row=document.createElement('div');row.className='row';
  row.innerHTML='<span></span><div class="track"><div class="fill"></div></div><output></output>';
  row.firstChild.textContent=label;$('bars').append(row);return row;
});
function showScores(scores){
  const best=scores?scores.indexOf(Math.max(...scores)):-1;
  rows.forEach((row,i)=>{
    const pct=scores?scores[i]*100:0;
    row.classList.toggle('top',i===best);row.querySelector('.fill').style.width=pct+'%';
    row.lastChild.textContent=scores?pct.toFixed(1)+'%':'—';
  });
  $('winner').textContent=best<0?'Awaiting signal':labels[best];
}
let samples=null, url=null;
function draw(){
 const canvas=$('wave'),ctx=canvas.getContext('2d'),dpr=devicePixelRatio||1;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 ctx.strokeStyle='#bded85';ctx.lineWidth=2;ctx.beginPath();
 if(samples){
  const bins=Math.max(1,Math.floor(w/4)),step=Math.max(1,Math.floor(samples.length/bins));
  let peak=0;for(const x of samples)peak=Math.max(peak,Math.abs(x));
  for(let i=0;i<bins;i++){
   let max=0;for(let j=i*step;j<Math.min(samples.length,(i+1)*step);j++)max=Math.max(max,Math.abs(samples[j]));
   const amp=Math.max(1,max/(peak||1)*h*.37);ctx.moveTo(i*4,h*.46-amp);ctx.lineTo(i*4,h*.46+amp);
  }
 }else{ctx.moveTo(0,h*.46);ctx.lineTo(w,h*.46);}
 ctx.stroke();
}
new ResizeObserver(draw).observe($('wave'));showScores(null);
async function run(file){
 const player=$('player');$('file').disabled=$('sample').disabled=true;
 player.pause();player.removeAttribute('src');player.hidden=true;
 if(url){URL.revokeObjectURL(url);url=null;}
 showScores(null);samples=null;draw();$('duration').textContent='5.0 s';
 const status=text=>{$('status').textContent=text;};
 try{
  status('Reading clip…');
  if(!file){const r=await fetch('./assets/demo.wav');if(!r.ok)throw new Error('Demo audio unavailable.');file=new File([await r.blob()],'LibriSpeech sample.wav',{type:'audio/wav'});}
  if(file.size>64*1024**2)throw new Error('Choose a clip under 64 MiB.');
  let decoded;
  try {decoded=await new OfflineAudioContext(1,1,16000).decodeAudioData(await file.arrayBuffer());}
  catch {throw new Error('This browser could not decode the audio. Try a WAV file or an MP4 with sound.');}
  const n=Math.min(80000,decoded.length);
  samples=new Float32Array(n);
  for(let c=0;c<decoded.numberOfChannels;c++){const ch=decoded.getChannelData(c);for(let i=0;i<n;i++)samples[i]+=ch[i]/decoded.numberOfChannels;}
  draw();$('duration').textContent=(n/16000).toFixed(2)+' s';
  url=URL.createObjectURL(file);player.src=url;player.hidden=false;
  status('Loading inference engine…');
  const {infer}=await import('./engine.js');
  const scores=await infer(samples,status);
  showScores(scores);status(file.name+' · audio prediction');
 }catch(e){status(e.message||'Prediction failed.');}
 finally{$('file').disabled=$('sample').disabled=false;$('file').value='';}
}
$('file').addEventListener('change',()=>{if($('file').files[0])run($('file').files[0]);});
$('sample').addEventListener('click',()=>run(null));
