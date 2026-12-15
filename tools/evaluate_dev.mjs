// Run from a served copy of public/. Supply local MELD development MP4s only.
import {chromium} from 'playwright-core';
import {appendFileSync, existsSync, readFileSync, readdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const faces = process.env.CAVERS_FACES === '1';
const [site, directory, output, concurrency = '1'] = process.argv.slice(2);
if (!site || !directory || !output || !/^[1-4]$/.test(concurrency)) {
  throw new Error('Usage: node tools/evaluate_dev.mjs SITE_URL DEV_MP4_DIRECTORY RESULTS.jsonl [1-4]');
}
const completed = new Set(existsSync(output)
  ? readFileSync(output, 'utf8').split('\n').filter(Boolean).map(row => JSON.parse(row).key)
  : []);
const pending = readdirSync(directory).filter(name => /^dia\d+_utt\d+\.mp4$/.test(name) && !completed.has(name));
const browser = await chromium.launch({executablePath: process.env.CAVERS_BROWSER, headless: true});
async function worker() {
  const page = await browser.newPage();
  try {
    await page.goto(site);
    // Intercept this path locally so no clip is ever uploaded to the site.
    await page.route('**/__meld_dev__/*', async route => {
      const key = new URL(route.request().url()).pathname.split('/').pop();
      if (!/^dia\d+_utt\d+\.mp4$/.test(key)) return route.abort();
      await route.fulfill({contentType: 'video/mp4', body: await readFile(join(directory, key))});
    });
    while (pending.length) {
      const key = pending.pop();
      const result = await page.evaluate(async ({key, faces}) => {
        const {classify} = await import('./classify.js');
        const {decodeClip} = await import('./decode.js');
        const bytes = await (await fetch('./__meld_dev__/' + key)).arrayBuffer();
        const start = performance.now();
        if (faces) {
          const {openVideo} = await import('./face.js');
          const video = await openVideo(new Blob([bytes], {type:'video/mp4'}), new AbortController().signal);
          try {
            const samples = await decodeClip(bytes);
            return {key, face:await video.sample(0, samples.length / 16000)};
          } finally { video.close(); }
        }
        const prediction = await classify(await decodeClip(bytes), true, () => {});
        return {key, ...prediction, ms: performance.now() - start};
      }, {key, faces});
      appendFileSync(output, JSON.stringify(result) + '\n');
    }
  } finally { await page.close(); }
}
try {
  await Promise.all(Array.from({length: Number(concurrency)}, worker));
} finally { await browser.close(); }
