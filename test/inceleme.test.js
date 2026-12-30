// Bağımsız incelemede bulunan hatalar (29 Aralık 2026)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { hazirla } from '../src/hazirlik.js';
import { ayarDogrula, ayarOku } from '../src/ayar.js';
import { dogrula } from '../src/recete.js';
import { kuralDenetle } from '../src/geo/kural.js';
import { dxfOku } from '../src/ice/dxf.js';
import { uret } from '../motor/uret.js';
import { RECETE, AYAR, ORNEKLER, flans } from './ornekler.js';
const C = (id, x, y, d) => ({ id, type: 'circle', x, y, d }), R = (id, x, y, w, h) => ({ id, type: 'rect', x, y, w, h, r: 0 });
const h = (s, r = {}) => hazirla(s, { ...RECETE, ...r }, AYAR, async (i) => uret(i));

test('1: diske yarım yazılırsa hata verir, eski dosya durur', async () => {
  const { guvenliYaz } = createRequire(import.meta.url)('../dosya.cjs'), y = join(fs.mkdtempSync(join(tmpdir(), 'pc-')), 'a.gcode'), W = fs.writeSync, metin = 'G0 X1 ş\n'.repeat(5000);
  guvenliYaz(y, 'eski');
  // parça parça yazan disk: tamamlanmalı
  fs.writeSync = (f, b, o = 0, n) => (typeof b === 'string' ? W(f, b.slice(0, 100)) : W(f, b, o, Math.min(n ?? b.length, 1000)));
  try { guvenliYaz(y, metin); } finally { fs.writeSync = W; }
  assert.equal(fs.readFileSync(y, 'utf8'), metin);
  // dolu disk: yarısından sonra hata
  let k = 0; fs.writeSync = (f, b, o = 0, n) => { if (k++ > 1) throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); return typeof b === 'string' ? W(f, b.slice(0, 100)) : W(f, b, o, Math.min(n ?? b.length, 1000)); };
  try { assert.throws(() => guvenliYaz(y, 'X'.repeat(9000))); } finally { fs.writeSync = W; }
  assert.equal(fs.readFileSync(y, 'utf8'), metin); assert.deepEqual(fs.readdirSync(join(y, '..')), ['a.gcode']);
});
const P = (g10 = 'G10 L20 P1 Z-2', g38 = 'G38.2 Z-50 F60', son = '') => `G91\n${g38}\nG90\n${g10}${son}`;
test('2: sıfırı kaydıran prob metni geçmez', () => {
  const g = uret({ ...flans(), recete: RECETE, ayar: AYAR }).gcode;
  for (const p of [P('G10 L20 P1 X0 Y0 Z-2'), P('G10 L20 P1 Z20'), P('G10 L20 P1 Z-20'), P('G10 L20 P2 Z-2'), P('G10 L20 P1'), P(undefined, 'G38.2 Z50 F60'), P(undefined, 'G38.2 Z-50 F6000'), P(undefined, 'G38.2 Z-50'), P(undefined, 'G38.2 X5 Z-50 F60'),
    P(undefined, undefined, '\nG55'), P(undefined, undefined, '\nG0 X50'), P(undefined, undefined, '\nG0 Z-5'), P(undefined, undefined, '\n$H'), P(undefined, undefined, '\nM5'), '; G38.2 Z-50 F60\n; G10 L20 P1 Z-2', 'G38.2 Z-50 F60\nG10 L20 P1 Z-2', 'G91\nG38.2 Z-50 F60\nG10 L20 P1 Z-2', 'G91\nG38.2 Z-50 F60\nG0 Z5\nG90\nG10 L20 P1 Z-2']) {
    assert.ok(ayarDogrula({ ...AYAR, prob: p }), p); assert.ok(kuralDenetle(g, { recete: RECETE, ayar: { ...AYAR, prob: p }, konturSayisi: 4 }).length, p);
  }
  for (const p of [AYAR.prob, P(), 'G91 G38.2 Z-50 F300\nG0 Z3\nG4 P0.2\nG38.2 Z-10 F60\nG90\nG10 L20 P0 Z-1.5']) assert.equal(ayarDogrula({ ...AYAR, prob: p }), null, p);
});
test('2: gizli ayarlar da denetlenir', () => { for (const [k, v] of [['sMax', 1], ['bindirme', 200], ['bindirme', 'x'], ['delikHizi', 1], ['delikHizi', NaN]]) { assert.ok(ayarDogrula({ ...AYAR, [k]: v }), k + v); assert.throws(() => ayarOku({ kose: 'fl', [k]: v })); } });
test('3: kerf izi komşu parçaya değemez', async () => {
  for (const [ad, s, r] of [['kaçık ada', [R(1, -60, -60, 120, 120), C(2, 0, 0, 60), C(3, 4.2, 0, 50)]], ['kenara yakın ada', [R(1, 0, 0, 100, 100), R(2, 20, 20, 60, 60), R(3, 21, 30, 30, 30)]], ['sıkışık daireler', [0, 1, 2, 3].map((i) => C(i + 1, (i % 2) * 43, Math.floor(i / 2) * 43, 40)), { leadin: 3 }]]) {
    const q = await h(s, r); if (ad === 'sıkışık daireler' && !q.engel) continue; assert.match(q.engel ?? 'geçti', /iz|yakın/, ad); assert.ok(q.konturlar.length);
  }
  assert.equal((await h([R(1, -60, -60, 120, 120), C(2, 0, 0, 60), C(3, 0, 0, 40)])).engel, undefined);
});
test('3: dizilişler taranır, geçen hiçbir iş kerften çok yaklaşmaz', async () => {
  const { interpret } = await import('../src/tablet/interp.js'), { kesimYolu } = await import('../src/geo/kural.js'); let gecen = 0, tasinan = 0;
  for (const ara of [1.5, 2, 2.6, 3, 4, 8]) for (const leadin of [0, 3, 5]) {
    const s = []; for (let i = 0; i < 4; i++) s.push(C(i + 1, (i % 2) * (40 + ara), Math.floor(i / 2) * (40 + ara * 0.7 + 0.5), 40));
    const q = await h(s, { leadin }); if (q.engel) continue; gecen++; tasinan += q.tasinan;
    const I = interpret(q.gcode); I.contours.forEach((k) => kesimYolu(I, k).forEach(([x, y]) => s.forEach((c) => assert.ok(Math.hypot(x - q.kayma[0] - c.x, y - q.kayma[1] - c.y) >= 20 + 0.7 - 0.09, `ara ${ara} giriş ${leadin}`))));
  }
  assert.ok(gecen > 4 && tasinan > 2, gecen + '/' + tasinan); // sıkışıkta giriş hurdada başka yere taşınır; yer yoksa ret: sekilayar.test.js
});
test('4: kerften kısa giriş kabul edilmez', () => { for (const l of [0.01, 0.3, 0.5]) assert.ok(dogrula({ ...RECETE, leadin: l })); assert.equal(dogrula({ ...RECETE, leadin: 0 }), null); assert.ok(dogrula({ ...RECETE, kesimZ: 0.00001 })); assert.ok(dogrula({ ...RECETE, delmeSn: 0 })); });
test('5: kerften dar kanal sessizce kaybolmaz', async () => {
  const kanal = { id: 2, type: 'path', closed: true, pts: [[20, 20], [40, 20], [40, 29.5], [80, 29.5], [80, 30.5], [40, 30.5], [40, 40], [20, 40]] };
  const q = await h([R(1, 0, 0, 100, 60), kanal]); assert.equal(q.engel, undefined, q.engel); assert.ok(q.uyarilar.some((u) => /dar/.test(u)), q.uyarilar.join()); assert.ok(q.kesilmeyen.length); assert.ok(q.kesilmeyen.flatMap((k) => k.pts).some((p) => p[0] > 77));
  const c = await h([{ id: 1, type: 'path', closed: true, pts: ORNEKLER.centik.dislar[0].pts }]); assert.ok(c.kesilmeyen.length);
  // Keskin köşe, dar olmayan parça: yanlış alarm yok
  const y = await h([{ id: 1, type: 'path', closed: true, pts: [[0, 0], [100, 0], [50, 80]] }, { id: 2, type: 'path', closed: true, pts: [[40, 10], [60, 10], [50, 60]] }, C(3, 200, 0, 30)]); assert.equal(y.engel, undefined, y.engel); assert.deepEqual(y.kesilmeyen, []);
});
test('dar boğazda bölünen delik anlaşılır mesajla reddedilir', async () => {
  const q = await h([R(1, -10, -10, 120, 60), { id: 2, type: 'path', closed: true, pts: [[0, 0], [30, 0], [30, 14.5], [60, 14.5], [60, 0], [90, 0], [90, 30], [60, 30], [60, 15.5], [30, 15.5], [30, 30], [0, 30]] }]);
  assert.match(q.engel ?? '', /ikiye bölünüyor/); assert.equal(q.gcode, undefined);
});
test('8: delik içindeki parçada yanlış sıra uyarısı yok', async () => { const q = await h([C(1, 0, 0, 200), C(2, 0, 0, 120), C(3, 0, 0, 60)]); assert.equal(q.engel, undefined); assert.deepEqual(q.uyarilar, []); });
test('9: yarım kalmış DXF açılmaz', () => {
  const bas = ['0', 'SECTION', '2', 'ENTITIES', '0', 'CIRCLE', '10', '0', '20', '0', '40', '50'], tam = [...bas, '0', 'ENDSEC', '0', 'EOF'].join('\n');
  assert.equal(dxfOku(tam).konturlar.length, 1); assert.throws(() => dxfOku(bas.join('\n')), /yarım/); assert.throws(() => dxfOku(bas.slice(0, -1).join('\n')), /yarım/); assert.equal(dxfOku([...bas, '0', 'ENDSEC'].join('\n')).konturlar.length, 1);
  const g = dxfOku(tam.replace('40\n50', '60\n1\n40\n50')); assert.equal(g.konturlar.length, 0); assert.equal(g.atlanan['görünmez'], 1);
});
