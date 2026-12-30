// Testlerin ortak örnek parçaları
import { cember } from '../src/geo/sekil.js';
export const RECETE = { id: 't', ad: 'Test 4 mm', kalinlik: 4, kerf: 1.4, hiz: 2500, delmeZ: 3.8, delmeSn: 1, kesimZ: 1.5, leadin: 3, amper: 60, hava: 5.5, not: '' };
export const AYAR = { kose: 'fl', guvenliZ: 10, prob: 'G91; Relative\nG38.2 Z-50 F60; Touch off Probe\nG90; Absolute\nG10 L20 P1 Z-2; Set Z Zero', bindirme: 1, delikHizi: 60, sMax: 1000 };
export const k = (...pts) => ({ pts, closed: true });
export const dik = (x, y, w, h) => k([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
export const flans = (dx = 0, dy = 0) => ({
  delikler: [cember(150 + dx, 150 + dy, 80), cember(201 + dx, 201 + dy, 18), cember(99 + dx, 99 + dy, 18)],
  dislar: [cember(150 + dx, 150 + dy, 200)],
});

// ---- FreeCAD ile karşılaştırılan örnekler. fc: FreeCAD'in çember/doğru tanımı; yoksa noktalar kullanılır. ----
import { readFileSync, existsSync } from 'node:fs';
import { konturlar } from '../src/geo/sekil.js';
import { dxfOku } from '../src/ice/dxf.js';
export const PARTSLIB = new URL('../../cnc_control/openbuilds-control/cam/partslib/DXF/', import.meta.url);
const daire = (x, y, d) => ({ ...cember(x, y, d), fc: { c: [x, y, d / 2] } });
const F = flans();
[[150, 150, 80], [201, 201, 18], [99, 99, 18]].forEach((c, i) => { F.delikler[i] = daire(...c); });
F.dislar[0] = daire(150, 150, 200);
const slot = (a, b, w) => konturlar({ type: 'slot', a, b, w })[0];
export const ORNEKLER = {
  flans: F,
  plaka: { delikler: [[20, 20], [100, 20], [100, 60], [20, 60]].map(([x, y]) => daire(x, y, 12)), dislar: [dik(0, 0, 120, 80)] },
  kucukDelik: { delikler: [daire(20, 20, 4), daire(60, 20, 8)], dislar: [dik(0, 0, 80, 40)] },
  kosebent: { delikler: [slot([20, 25], [60, 25], 12), slot([25, 80], [25, 120], 12)], dislar: [konturlar({ type: 'kosebent', x: 0, y: 0, w: 150, h: 150, t: 50 })[0]] },
  ada: { delikler: [daire(100, 100, 120)], dislar: [dik(0, 0, 200, 200), daire(100, 100, 60)] },
  uclu: { delikler: [0, 1, 2].map((i) => daire(25 + i * 60, 25, 16)), dislar: [0, 1, 2].map((i) => dik(i * 60, 0, 50, 50)) },
  centik: { delikler: [], dislar: [k([0, 0], [100, 0], [100, 60], [50.5, 60], [50.5, 40], [49.5, 40], [49.5, 60], [0, 60])] },
};
if (existsSync(new URL('ANIMALS/FISH.dxf', PARTSLIB))) ORNEKLER.balik = { delikler: [], dislar: dxfOku(readFileSync(new URL('ANIMALS/FISH.dxf', PARTSLIB), 'latin1')).konturlar };
