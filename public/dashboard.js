const colors = ['#fa9182','#adab65','#c4a0f4','#f8ce61','#8da9bf','#79afff','#55d9ba'];
const byId = id => document.getElementById(id);

export function topLabel(scores, labels) {
  return scores ? labels[scores.indexOf(Math.max(...scores))] : 'unscored';
}

export function renderSummary({windows, scores}, labels) {
  const ribbon = byId('ribbon');
  const legend = byId('legend');
  ribbon.replaceChildren();
  legend.replaceChildren();
  const counts = new Map();
  let end = 0;
  windows.forEach((item, index) => {
    const label = topLabel(item.scores, labels);
    const color = colors[labels.indexOf(label)] || '#444c55';
    const segment = document.createElement('button');
    segment.style.background = color;
    segment.style.flexGrow = item.end - end;
    end = item.end;
    segment.title = 'Window ' + (index + 1) + ' · ' + label;
    segment.setAttribute('aria-label', segment.title);
    segment.disabled = windows.length === 1;
    segment.onclick = () => byId('windows').children[index].click();
    ribbon.append(segment);
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  for (const [label, count] of counts) {
    const key = document.createElement('span');
    key.style.borderColor = colors[labels.indexOf(label)] || '#444c55';
    key.textContent = label + ' · ' + count;
    legend.append(key);
  }
  const faces = windows.filter(item => item.face).length;
  const texts = windows.filter(item => item.mode === 'combined').length;
  byId('summary').textContent = 'Overall · ' + topLabel(scores, labels) + '  /  ' +
    end.toFixed(1) + ' s  /  Windows with faces · ' + faces + '  /  With English text · ' + texts;
}

export function exportReport(name, labels, report, format) {
  let data;
  if (format === 'json') {
    data = new Blob([JSON.stringify({file:name, labels, ...report}, null, 2)], {type:'application/json'});
  } else {
    const rows = [['start_seconds', 'end_seconds', 'prediction', 'speech_mode', 'face_used', ...labels]];
    for (const item of report.windows) {
      rows.push([item.start, item.end, topLabel(item.scores, labels), item.speech ? item.mode : 'none',
        Boolean(item.face), ...(item.scores || labels.map(() => ''))]);
    }
    data = new Blob([rows.map(row => row.join(',')).join('\r\n')], {type:'text/csv'});
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = 'emotion-timeline.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
