// En ve boy ayrı ayrı, oranı koruyarak; tutamakla ve yazarak
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { konturlar, kutu, uzak, parcaUzak } from '../src/geo/sekil.js';
import { boyutla, enBoy, olcekle, cevir, aynala, serbestMi, oranKorunur } from '../src/geo/duzenle.js';
import { girisNokta } from '../src/sekilayar.js';
import { hazirReceteler } from '../src/recete.js';
import { hazirAyar } from '../src/ayar.js';
import { hazirla } from '../src/hazirlik.js';
import { uret } from '../motor/uret.js';
import './yazi-kur.js';

const S = {
  rect: { type: 'rect', x: 3, y: 4, w: 100, h: 60, r: 8 }, circle: { type: 'circle', x: 50, y: 40, d: 100 }, slot: { type: 'slot', a: [0, 0], b: [80, 0], w: 20 }, arc: { type: 'arc', x: 0, y: 0, r: 40, b0: 20, b1: 200 },
  text: { type: 'text', x: 5, y: 6, metin: 'OB', h: 40 }, flans: { type: 'flans', x: 100, y: 100, D: 200, d: 80, n: 4, hd: 18, pcd: 145 }, plaka: { type: 'plaka', x: 0, y: 0, w: 200, h: 120, r: 10, hd: 14, off: 25 },
  berkitme: { type: 'berkitme', x: 0, y: 0, w: 100, h: 80, c: 10 }, kosebent: { type: 'kosebent', x: 0, y: 0, w: 150, h: 120, t: 40 }, path: { type: 'path', closed: true, pts: [[10, 10], [60, 10], [40, 50]] }, import: { type: 'import', cs: [{ closed: true, pts: [[0, 0], [90, 0], [90, 40], [0, 40]] }] },
};
const B = (s) => { const b = kutu(konturlar(s)); return [b[2] - b[0], b[3] - b[1]]; }, yakin = (a, b, t = 0.02, m = '') => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= t, `${m} ${a} ≠ ${b}`));

test('her şekilde en ve boy ayrı yazılır, öteki ölçü değişmez', () => {
  for (const [ad, s] of Object.entries(S)) {
    const [e, b] = enBoy(s); yakin(B(s), [e, b], 0.05, ad);
    const x = boyutla(s, 0, e * 1.7, false); yakin(B(x), [e * 1.7, b], 0.08, ad + ' en'); yakin(enBoy(x), [e * 1.7, b], 0.05, ad);
    const y = boyutla(s, 1, b * 0.6, false); yakin(B(y), [e, b * 0.6], 0.08, ad + ' boy');
    const k = boyutla(s, 0, e * 2, true); yakin(B(k), [e * 2, b * 2], 0.06, ad + ' oran');
    const g = boyutla(boyutla(s, 0, e * 1.7, false), 0, e, false); yakin(B(g), [e, b], 0.05, ad + ' geri');
  }
  assert.deepEqual(boyutla(boyutla(S.circle, 0, 150, false), 0, 100, false), S.circle);
});
test('tutamakla: seçim kutusu istenen ölçüye gelir, sabit köşe yerinde; çevrik ve aynalı da', () => {
  for (const [ad, s0] of Object.entries(S)) for (const s of [s0, cevir(s0, 90, [7, 9]), cevir(s0, 270, [7, 9]), aynala(s0, 'x', [0, 0]), aynala(s0, 'y', [0, 0])]) {
    assert.ok(serbestMi(s), ad); const b = kutu(konturlar(s)), n = kutu(konturlar(olcekle(s, 1.5, 0.8, [b[0], b[3]]))); yakin(n, [b[0], b[3] - (b[3] - b[1]) * 0.8, b[0] + (b[2] - b[0]) * 1.5, b[3]], 0.1, ad);
  }
  for (const ad of ['rect', 'slot', 'text', 'flans']) assert.equal(serbestMi(cevir(S[ad], 30, [0, 0])), false, ad);
  assert.deepEqual(Object.keys(S).filter((k) => oranKorunur(S[k])), ['circle', 'arc', 'text', 'flans', 'import']);
});
test('kanal: uçları yuvarlak kalır, dik kanalda en genişliktir, boy eni geçince yönü döner', () => {
  const u = boyutla(S.slot, 1, 30, false); assert.deepEqual([u.w, uzak(u.a, u.b)], [30, 70]);
  const d = { type: 'slot', a: [10, 0], b: [10, 80], w: 20 }; assert.deepEqual(enBoy(d), [20, 100]); assert.equal(boyutla(d, 0, 26, false).w, 26);
  const z = boyutla(S.slot, 1, 160, false); assert.equal(z.w, 100); yakin(z.a, [40, -30]); yakin(z.b, [40, 30]);
  const e = cevir(S.slot, 30, [0, 0]); yakin(enBoy(e), [100, 20]); yakin(enBoy(boyutla(e, 0, 140, false)), [140, 20]); yakin(enBoy(boyutla(boyutla(e, 1, 100, false), 1, 20, false)), [100, 20]);
});
test('oval: hatası küçük, döndürülmüş daire yan yatmaz, flanşın cıvata delikleri yuvarlak', () => {
  for (const [en, boy] of [[300, 40], [40, 300]]) { const o = boyutla(boyutla(S.circle, 0, en, false), 1, boy, false), p = konturlar(o)[0].pts; for (let i = 0; i < 2000; i++) { const t = (i / 2000) * 2 * Math.PI, q = [50 + (en / 2) * Math.cos(t), 40 + (boy / 2) * Math.sin(t)]; assert.ok(Math.min(...p.map((a, j) => parcaUzak(q, a, p[(j + 1) % p.length]))) < 0.025); } }
  for (const s of [cevir({ ...S.circle, oz: { 0: { giris: [30, 120] } } }, 33, [0, 0]), aynala(cevir({ ...S.circle, oz: { 0: { giris: [30, 120] } } }, 33, [0, 0]), 'x', [0, 0])]) { const o = boyutla(s, 0, 100.001, false); yakin(B(boyutla(s, 0, 160, false)), [160, 100]); yakin(girisNokta(konturlar(o)[0].pts, o.oz[0].giris), girisNokta(konturlar(s)[0].pts, s.oz[0].giris), 0.05); }
  const f = konturlar(boyutla(S.flans, 0, 300, false)); assert.equal(f.length, 6); yakin(B({ type: 'import', cs: [f[1]] }), [120, 80]); for (const k of f.slice(2)) yakin(B({ type: 'import', cs: [k] }), [18, 18]);
});
test('oval, uzatılmış flanş, yazı ve kanaldan G-code çıkar, denetimden geçer', async () => {
  const R = hazirReceteler().find((r) => r.id === 'm4'), A = { ...hazirAyar(), kose: 'fl' };
  for (const s of [boyutla(S.circle, 1, 60, false), boyutla(S.flans, 0, 300, false), boyutla(S.text, 0, 160, false), boyutla(S.slot, 1, 100, false), boyutla(S.slot, 1, 160, false)]) { const r = await hazirla([{ id: 1, ...s }], R, A, async (i) => uret(i)); assert.equal(r.engel, undefined, s.type + ': ' + r.engel); assert.ok(r.gcode); }
});
