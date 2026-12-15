import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const [site, mp4] = process.argv.slice(2);
if (!site) throw new Error('Usage: node tools/check_studio.mjs SITE_URL [ENGLISH_SPEECH_MP4]');
const browser=await chromium.launch({executablePath:process.env.CAVERS_BROWSER,headless:true});
const errors=[];
async function open(){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.on('pageerror',err=>errors.push(err.message));
 page.on('requestfailed',request=>console.warn(request.url(),request.failure()?.errorText));
 await page.goto(site);
 assert.equal(await page.inputValue('#source'), 'speech');
 assert.equal(await page.locator('#full').isChecked(), true);
 await page.waitForSelector('#dev-metrics tr');
 assert.equal(await page.locator('#use-text').isChecked(),true);
 assert.equal(await page.locator('#dev-metrics tr').count(),4);
 assert.match(await page.locator('#fusion-results').innerText(),/494.*493.*992.*116/);
 assert.match(await page.locator('#dev-coverage').innerText(),/1,108.*163/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 return page;
}
async function finish(page){
 await page.waitForFunction(()=>!document.querySelector('#file').disabled,{}, {timeout:140000});
 const status=await page.locator('#status').innerText();
 const scores=(await page.locator('.row output').allTextContents()).map(parseFloat);
 assert.ok(scores.every(Number.isFinite) && Math.abs(scores.reduce((a,b)=>a+b,0)-100)<0.4,status);
 return status;
}
try{
 const page=await open();
 const external=[], methods=[];
 page.on('request',req=>{
  if(/^https?:/.test(req.url()) && new URL(req.url()).origin!==new URL(site).origin)external.push(req.url());
  if(req.method()!=='GET')methods.push(req.method());
 });
 await page.click('#sample');
 assert.match(await finish(page),/Audio \+ English transcript/);
 assert.ok(await page.locator('#transcript').innerText());
 console.log('Demo with ASR',await page.locator('#transcript').innerText());
 await page.uncheck('#use-text');
 await page.click('#sample');
 assert.match(await finish(page),/Audio only/);
 assert.equal(await page.locator('#recognized').isHidden(),true);
 const ref=JSON.parse(readFileSync(new URL('./demo-reference.json', import.meta.url),'utf8'));
 assert.equal((await page.locator('#winner').innerText()).toLowerCase(),ref.emotion);
 const scores=await page.locator('.row output').allTextContents();
 const delta=Math.max(...Object.values(ref.scores).map((v,i)=>Math.abs(parseFloat(scores[i])/100-v)));
 assert.ok(delta<.015); console.log('Audio parity',ref.emotion,delta);
 await page.check('#use-text');
 if (mp4) {
   await page.uncheck('#full');
   await page.locator('#file').setInputFiles(mp4);
   assert.match(await finish(page),/Audio \+ English transcript/);
   console.log('MP4',await page.locator('#winner').innerText(),await page.locator('#transcript').innerText());
 }
 const wave=Buffer.alloc(44+32000);
 wave.write('RIFF'); wave.writeUInt32LE(wave.length-8,4); wave.write('WAVEfmt ',8);
 wave.writeUInt32LE(16,16); wave.writeUInt16LE(1,20); wave.writeUInt16LE(1,22);
 wave.writeUInt32LE(16000,24); wave.writeUInt32LE(32000,28); wave.writeUInt16LE(2,32);
 wave.writeUInt16LE(16,34); wave.write('data',36); wave.writeUInt32LE(32000,40);
 await page.locator('#file').setInputFiles({name:'silence.wav',mimeType:'audio/wav',buffer:wave});
 assert.match(await finish(page),/Audio only.*No recognized/);
 await page.locator('#file').setInputFiles({name:'invalid.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
 await page.waitForFunction(()=>!document.querySelector('#file').disabled);
 assert.match(await page.locator('#status').innerText(),/could not decode/);
 assert.equal(await page.locator('#winner').textContent(),'Awaiting signal');
 assert.equal(await page.locator('#recognized').isHidden(),true);
 assert.deepEqual(external,[]);assert.deepEqual(methods,[]);
 await page.close();
 const fallback=await open();
 // Model download happens in a worker. Intercept worker traffic at context level.
 await fallback.context().route('**/assets/asr-en.tar.gz',route=>route.fulfill({status:503,body:'Unavailable'}));
 await fallback.check('#use-text');
 await fallback.click('#sample');
 assert.match(await finish(fallback),/Audio only.*unavailable/);
 assert.deepEqual(errors,[]);
 console.log('Passed silence, invalid file, missing ASR model, mobile width and local-only checks');
}finally{await browser.close();}
