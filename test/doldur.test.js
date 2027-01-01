// Sacı doldur: sığdığı kadar yerleştirme, oran, sabit adet, artık ve yarım sac
import { test } from 'node:test'; import assert from 'node:assert/strict';
import './yazi-kur.js';
import { uret } from '../motor/uret.js'; import { yerles } from '../motor/yerles.js'; import { hazirla } from '../src/hazirlik.js'; import * as Y from '../src/yerlesim.js'; import { kont } from '../src/belge.js'; import { RECETE, AYAR } from './ornekler.js';
const A = { id: 1, type: 'plaka', x: 0, y: 0, w: 100, h: 60, r: 5, hd: 12, off: 15 }, K = { id: 2, type: 'rect', x: 300, y: 0, w: 40, h: 30, r: 0 }, dik = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]], u = async (i) => uret(i), B = Y.parcaBul([A, K]), G = await Y.girisleriBul(B.parcalar, RECETE, AYAR, u), ARA = { bosluk: 5, pay: 10 };
function koy(adet, doldur, saclar, ek = {}) {
  const r = yerles({ ...ARA, don: 90, sure: 6000, sessiz: 800, doldur, saclar, parcalar: B.parcalar.filter((p) => adet[p.key] !== undefined).map((p) => ({ id: p.key, adet: adet[p.key], kerf: RECETE.kerf, halkalar: p.sekiller.flatMap(kont).map((k) => k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]])), girisler: G.girisler[p.key].map((g) => g.yol) })), ...ek }, ek.iyi, ek.dur), n = { 1: 0, 2: 0 };
  for (const s of r.saclar) { const q = saclar.find((k) => k.id === s.id); assert.equal(Y.denetle(Y.kopyalar(s, B.parcalar, G.girisler), q.halka, ARA, null, q.dolu).size, 0); for (const y of s.yer) n[y.p]++; } assert.equal(new Set(r.saclar.map((s) => s.id)).size, r.saclar.length, 'sac bir kez kullanılır'); return { r, n };
}
const SAC = [{ id: 's', ad: 's', halka: dik(600, 400) }];
test('tek parça sığdığı kadar: elle sığdırılandan az değil, tek sac, G-code hazırlanır', async () => {
  const { r, n } = koy({ 1: 1 }, [1], SAC); assert.equal(r.saclar.length, 1); assert.deepEqual(r.sigmayan, []); assert.ok(n[1] >= 25, 'düz dizilse 5 × 5 sığar: ' + n[1]); const s = await hazirla(Y.sacSekilleri(r.saclar[0], B.parcalar, G.girisler), RECETE, AYAR, u, { halka: dik(600, 400), sifir: [0, 0], bekle: 0 }); assert.equal(s.engel, undefined, s.engel); assert.equal(s.parca, n[1]);
});
test('iki parça birlikte: yazılan oran korunur, artan boşluk dolar', () => {
  for (const [a, k] of [[1, 1], [1, 3], [10, 20]]) { const { n } = koy({ 1: a, 2: k }, [1, 2], SAC), t = Math.floor(Math.min(n[1] / a, n[2] / k) * (a === 10 ? 10 : 1)), alan = (n[1] * 6000 + n[2] * 1200) / 240000; assert.ok(t >= 8, `${a}:${k} → ${n[1]}, ${n[2]}`); assert.ok(alan > 0.55, 'doluluk ' + alan); assert.equal(koy({ 2: 1 }, [2], [{ ...SAC[0], dolu: [] }]).n[1], 0); }
});
test('biri sabit: adedi kadar konur, kalan yer öbürüyle dolar; sabit sığmazsa söylenir', () => {
  let { r, n } = koy({ 1: 5, 2: 1 }, [2], SAC); assert.equal(n[1], 5); assert.ok(n[2] > 40, String(n[2])); assert.deepEqual(r.sigmayan, []); ({ r, n } = koy({ 1: 1, 2: 7 }, [1], SAC)); assert.equal(n[2], 7); assert.ok(n[1] >= 18, String(n[1]));
  ({ r, n } = koy({ 1: 60, 2: 1 }, [2], SAC)); assert.ok(r.sigmayan.length > 0 && r.sigmayan.every((q) => q.p === 1)); assert.equal(n[1] + r.sigmayan.length, 60);
});
test('artık ve yarım sac da dolar, seçilen köşe ve yönle; hiç sığmazsa boş döner', () => {
  const dolu = [[[20, 20], [250, 20], [250, 200], [20, 200]]], saclar = [{ id: 'y', ad: 'y', halka: dik(600, 400), artik: true, dolu }, { id: 'a', ad: 'a', halka: [[0, 0], [300, 20], [280, 260], [10, 240]], artik: true }]; const { r, n } = koy({ 1: 1, 2: 1 }, [1, 2], saclar, { kose: 'fr', dizi: 'x' }); assert.equal(r.saclar.length, 2); assert.ok(n[1] >= 12, String(n[1]));
  assert.deepEqual(koy({ 1: 1 }, [1], [{ id: 'k', ad: 'k', halka: dik(60, 50) }]).r.saclar, []);
});
test('"Yeter" ile hemen durur ve eldekini verir; adet denetimi dolduranı serbest bırakır; kayıt okunur', () => {
  const t = Date.now(), { n } = koy({ 1: 1, 2: 1 }, [1, 2], [{ id: 's', ad: 's', halka: dik(1500, 1000) }], { dur: () => true }); assert.ok(n[1] > 0); assert.ok(Date.now() - t < 8000);
  const s = { saclar: [{ yer: [{ p: 1 }, { p: 1 }, { p: 2 }] }], sigmayan: [] }; assert.deepEqual(Y.adetDenetle(s, { 1: 1, 2: 1 }, [1]), []); assert.deepEqual(Y.adetDenetle(s, { 1: 1, 2: 2 }, [1]), ['2']); assert.deepEqual(Y.yerlesimOku({}).doldur, []); assert.deepEqual(Y.yerlesimOku({ doldur: [1] }).doldur, [1]); assert.throws(() => Y.yerlesimOku({ doldur: ['x'] }));
});
