// Spracherkennung im Hintergrund. Das Modell (Whisper) lädt der Browser einmal von Hugging Face und behält es dann.
// Dein Ton verlässt den Computer nicht: gerechnet wird hier, auf der Grafikkarte oder dem Prozessor.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

let pipe = null, loaded = '';
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'load') {
      const key = JSON.stringify([m.model, m.device, m.dtype]);
      if (loaded !== key) {
        await pipe?.dispose?.(); pipe = null; loaded = '';
        const files = {};
        pipe = await pipeline('automatic-speech-recognition', m.model, {
          device: m.device, dtype: m.dtype,
          progress_callback: p => { if (p.status === 'progress' && p.total > 1e6) { files[p.file] = [p.loaded, p.total]; const v = Object.values(files); self.postMessage({ type: 'progress', loaded: v.reduce((a, x) => a + x[0], 0), total: v.reduce((a, x) => a + x[1], 0) }) } }
        });
        loaded = key;
      }
      self.postMessage({ type: 'ready' });
    } else if (m.type === 'hear') {
      const r = await pipe(m.audio, { return_timestamps: 'word', language: m.language || 'german', task: 'transcribe' });
      self.postMessage({ type: 'words', id: m.id, text: r.text, words: (r.chunks || []).map(c => ({ w: c.text, a: c.timestamp[0], b: c.timestamp[1] })) });
    }
  } catch (e) { self.postMessage({ type: 'error', id: m.id, message: String(e?.message || e).slice(0, 400) }) }
};
