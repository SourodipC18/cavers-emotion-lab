let loading;
async function loadRecognizer() {
  if (!globalThis.Vosk) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('./assets/vosk.js', import.meta.url).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Speech recognizer unavailable'));
      document.head.append(script);
    });
  }
  const url = new URL('./assets/asr-en.tar.gz', import.meta.url).href;
  const model = new globalThis.Vosk.Model(url, -1);
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      model.removeEventListener('load', onLoad);
      model.removeEventListener('error', fail);
      model.worker.removeEventListener('error', fail);
    }
    function fail(event) {
      event?.preventDefault();
      cleanup();
      // The public terminate() asks the decoder to free a model that failed to load.
      // Stop the underlying Worker directly on this initialization-error path.
      model.worker.terminate();
      reject(new Error('Speech model unavailable'));
    }
    function onLoad(event) {
      if (!event.detail.result) return fail();
      cleanup();
      resolve(model);
    }
    const timer = setTimeout(fail, 90000);
    model.addEventListener('load', onLoad);
    model.addEventListener('error', fail);
    model.worker.addEventListener('error', fail);
  });
}
export async function transcribe(samples) {
  if (!loading) {
    loading = loadRecognizer().catch(error => { loading = null; throw error; });
  }
  const model = await loading;
  const recognizer = new model.KaldiRecognizer(16000);
  try {
    return await new Promise((resolve, reject) => {
      let flushing = false;
      const parts = [];
      const timeout = setTimeout(() => reject(new Error('Transcription timed out')), 20000);
      function received(message) {
        if (message.result.text) parts.push(message.result.text);
        if (flushing) { clearTimeout(timeout); resolve(parts.join(' ').trim()); }
        else { flushing = true; recognizer.retrieveFinalResult(); }
      }
      recognizer.on('error', event => { clearTimeout(timeout); reject(new Error(event.error)); });
      recognizer.on('result', received);
      recognizer.on('partialresult', received);
      recognizer.acceptWaveformFloat(samples.subarray(0,80000),16000);
    });
  } finally { recognizer.remove(); }
}
