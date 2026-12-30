// yerles() ayrı iş parçacığında: ekran donmaz, sonuç geldikçe gönderilir, istenince durur
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { yerles } from './yerles.js';

if (!isMainThread && workerData?.yerlesim) {
  const b = new Int32Array(workerData.bayrak);
  try { parentPort.postMessage({ son: yerles(workerData.yerlesim, (iyi) => parentPort.postMessage({ iyi }), () => Atomics.load(b, 0) === 1) }); } catch (e) { parentPort.postMessage({ hata: e.message }); }
}

// → { sonuc: Promise, dur() }. dur() o ana kadarki en iyi sonucu döndürür
export function yerlesIscide(is, iyi = () => {}) {
  const bayrak = new SharedArrayBuffer(4), w = new Worker(fileURLToPath(import.meta.url), { workerData: { yerlesim: is, bayrak } });
  return {
    dur: () => Atomics.store(new Int32Array(bayrak), 0, 1),
    sonuc: new Promise((tamam, red) => {
      w.on('message', (m) => { if (m.iyi) iyi(m.iyi); else if (m.hata) red(new Error('Yerleştirme hata verdi: ' + m.hata)); else tamam(m.son); });
      w.once('error', (e) => red(new Error('Yerleştirme çöktü: ' + e.message))); w.once('exit', () => red(new Error('Yerleştirme cevap vermeden kapandı')));
    }),
  };
}
