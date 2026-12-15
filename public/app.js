import {renderSummary, exportReport, topLabel} from './dashboard.js';
import {readMedia} from './decode.js';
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
let job;
function setSource() {
  const visual = $('source').value === 'face';
  $('use-text').disabled = $('sample').disabled = visual;
  $('face-hint').hidden = $('source').value === 'speech';
}
$('source').onchange = setSource;
setSource();
const player = $('player');
const status = message => { $('status').textContent = message; };
$('cancel').onclick = () => {
  job.abort();
  status('Stopping after the current operation…');
};

function display(result, title) {
  showScores(result.scores);
  $('components').hidden = !(result.speech && result.face);
  if (!$('components').hidden) {
    $('components').textContent = 'Speech · ' + topLabel(result.speech, labels) +
      '   /   Face · ' + topLabel(result.face, labels);
  }
  $('recognized').hidden = !result.text;
  $('transcript').textContent = result.text || '';
  const mode = result.mode === 'face' ? 'Facial expression' : result.mode === 'combined' ? 'Audio + English transcript' : 'Audio only';
  if (!result.scores) $('winner').textContent = 'No clear face';
  const source = result.face && result.speech ? mode + ' + face' : mode;
  status([title, source, result.reason, result.visualReason].filter(Boolean).join(' · '));
}

function clock(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

function showTimeline(report, name) {
  const {windows, scores} = report;
  $('timeline').hidden = false;
  renderSummary(report, labels);
  $('download').onclick = () => exportReport(name, labels, report, 'json');
  $('csv').onclick = () => exportReport(name, labels, report, 'csv');
  $('overview').hidden = windows.length === 1;
  $('timeline').querySelector('.hint').hidden = windows.length === 1;
  if (windows.length === 1) {
    display(windows[0], name);
    return;
  }
  const scored = windows.filter(item => item.scores).length;
  const buttons = [];
  function select(index) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    player.pause();
    player.ontimeupdate = null;
    if (index === null) {
      showScores(scores);
      $('components').hidden = true;
      $('recognized').hidden = true;
      $('transcript').textContent = '';
      if (!scores) $('winner').textContent = 'No clear face';
      status(name + ' · Overall · ' + scored + ' of ' + windows.length + ' windows scored');
      return;
    }
    const item = windows[index];
    display(item, 'Window ' + (index + 1));
    if (player.readyState === 0) {
      status('Scores available. Playback unavailable for this format.');
      return;
    }
    player.currentTime = item.start;
    player.ontimeupdate = () => {
      if (player.currentTime >= item.end) {
        player.pause();
        player.ontimeupdate = null;
      }
    };
    player.play().catch(() => status('Scores available. Playback unavailable for this format.'));
  }
  windows.forEach((item, index) => {
    const button = document.createElement('button');
    const range = document.createElement('small');
    range.textContent = clock(item.start) + ' – ' + clock(item.end);
    button.append(range);
    if (item.scores) {
      const top = Math.max(...item.scores);
      button.append(labels[item.scores.indexOf(top)] + ' · ' + (top * 100).toFixed(1) + '%');
    } else button.append('No clear face');
    button.onclick = () => select(index);
    buttons.push(button);
    $('windows').append(button);
  });
  $('overview').onclick = () => select(null);
  select(null);
}

async function run(file) {
  job = new AbortController();
  const {signal} = job;
  const controls = ['file', 'sample', 'use-text', 'full', 'source'];
  controls.forEach(id => { $(id).disabled = true; });
  $('cancel').hidden = false;
  $('components').hidden = $('timeline').hidden = $('recognized').hidden = true;
  $('windows').replaceChildren();
  $('overview').onclick = $('download').onclick = $('csv').onclick = null;
  $('transcript').textContent = '';
  player.pause();
  player.ontimeupdate = null;
  player.removeAttribute('src');
  player.load();
  player.hidden = true;
  if (url) URL.revokeObjectURL(url);
  showScores(null);
  samples = null;
  draw();
  $('duration').textContent = '—';
  let video;
  const progress = message => { if (!signal.aborted) status(message); };
  try {
    progress('Reading clip…');
    if (!file) {
      const response = await fetch('./assets/demo.wav', {signal});
      if (!response.ok) throw new Error('Demo audio unavailable.');
      file = new File([await response.blob()], 'LibriSpeech sample.wav', {type:'audio/wav'});
    }
    if (file.size > 64 * 1024 ** 2) throw new Error('Choose a clip up to 64 MiB.');
    const full = $('full').checked;
    let length;
    let playback = file;
    const source = $('source').value;
    if (source !== 'speech') {
      const {openVideo} = await import('./face.js');
      try {
        video = await openVideo(file, signal);
      } catch (error) {
        signal.throwIfAborted();
        if (source === 'face') throw error;
      }
    }
    if (source !== 'face') {
      try {
        const media = await readMedia(file, full, progress);
        samples = media.samples;
        playback = media.playback;
      } catch (error) {
        if (!video) throw error;
      }
    }
    if (samples && video && !samples.some(value => Math.abs(value) > 0.00001)) samples = null;
    const duration = samples ? samples.length / 16000 : video.duration;
    if (full && duration > 600) throw new Error('Choose a clip up to 10 minutes or use preview.');
    length = Math.round((full ? duration : Math.min(5, duration)) * 16000);
    signal.throwIfAborted();
    draw();
    $('duration').textContent = (length / 16000).toFixed(2) + ' s';
    url = URL.createObjectURL(playback);
    player.src = url;
    player.hidden = false;
    const {analyze} = await import('./timeline.js');
    const report = await analyze({samples, video, length, source}, $('use-text').checked, progress, signal);
    signal.throwIfAborted();
    showTimeline({...report, source, englishTranscript:source !== 'face' && $('use-text').checked}, file.name);
  } catch (error) {
    status(signal.aborted ? 'Analysis stopped.' : error.message || 'Prediction failed.');
  } finally {
    video?.close();
    controls.forEach(id => { $(id).disabled = false; });
    setSource();
    $('cancel').hidden = true;
    $('file').value = '';
  }
}
$('file').addEventListener('change',()=>{if($('file').files[0])run($('file').files[0]);});
$('sample').addEventListener('click',()=>run(null));

async function showDevelopmentResults() {
  const [report, fusion] = await Promise.all(['audio-transcript-dev', 'fusion-dev'].map(async name => {
    const response = await fetch('./benchmarks/' + name + '.json');
    if (!response.ok) throw new Error('Development results unavailable.');
    return response.json();
  }));
  for (const [label, metrics] of [
    ['Old · audio only', report.audio_only],
    ['Audio + transcript', report.audio_plus_transcript],
    ['Speech + face', fusion.combined],
    ['Always neutral', report.always_neutral],
  ]) {
    const row = $('dev-metrics').insertRow();
    for (const value of [label, (100 * metrics.accuracy).toFixed(2) + '%', metrics.macro_f1.toFixed(4)]) {
      row.insertCell().textContent = value;
    }
  }
  $('fusion-results').textContent = 'Adding facial scores improved macro-F1 but reduced correct predictions from ' +
    fusion.speech.correct + ' to ' + fusion.combined.correct + '. A face was detected in ' + fusion.faces +
    ' clips. The other ' + fusion.speech_fallback + ' used speech alone.';
  report.labels.forEach((emotion, index) => {
    const row = $('dev-emotions').insertRow();
    const count = report.audio_only.per_emotion[emotion].support;
    const audio = report.audio_only.confusion_matrix[index][index];
    const combined = report.audio_plus_transcript.confusion_matrix[index][index];
    for (const value of [emotion, count, audio, combined]) row.insertCell().textContent = value;
  });
  $('dev-coverage').textContent = report.scored.toLocaleString('en-US') + ' clips scored from ' +
    report.annotated.toLocaleString('en-US') + ' annotations. The transcript setting used audio alone on ' +
    report.mode_counts.fallback + ' clips.';
}
showDevelopmentResults().catch(() => {
  $('dev-coverage').textContent = 'The development report could not be loaded.';
});
