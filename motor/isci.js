// uret() ayrı iş parçacığında: büyük işte ekran donmasın
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { uret, MotorHatasi } from './uret.js';

if (!isMainThread && workerData?.plazmaIstek) {
  try { parentPort.postMessage({ sonuc: uret(workerData.plazmaIstek) }); } catch (e) {
    parentPort.postMessage({ hata: { mesaj: e.mesaj ?? 'Beklenmeyen hata: ' + e.message, konturlar: e.konturlar ?? [] } });
  }
}

export function uretIscide(istek) {
  return new Promise((tamam, red) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { plazmaIstek: istek } });
    w.once('message', (m) => (m.hata ? red(new MotorHatasi(m.hata.mesaj, m.hata.konturlar)) : tamam(m.sonuc)));
    w.once('error', (e) => red(new MotorHatasi('G-code motoru çöktü: ' + e.message)));
    w.once('exit', () => red(new MotorHatasi('G-code motoru cevap vermeden kapandı')));
  });
}
