import { test } from 'node:test';
import assert from 'node:assert/strict';
import './yazi-kur.js';
import { kirp, yuvarla, cevir, aynala, DuzenlemeHatasi } from '../src/geo/duzenle.js';
import { yaziKonturu, eksikHarfler } from '../src/geo/yazi.js';
import { konturlar, kutu, boy, uzak } from '../src/geo/sekil.js';
import { coz } from '../src/geo/analiz.js';

const yakin = (a, b, t = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= t, a + ' ≠ ' + b));
const cizgi = (id, a, b) => ({ id, type: 'path', closed: false, pts: [a, b] });

test('kırpma: çemberin içindeki çizgi', () => {
  const S = [{ id: 1, type: 'circle', x: 0, y: 0, d: 20 }, cizgi(2, [-50, 0], [50, 0])];
  const r = kirp(S, [1, 0.2]);
  assert.deepEqual(r.map((s) => s.type), ['circle', 'path', 'path']);
  yakin(kutu(konturlar(r[1])), [-50, 0, -10, 0], 0.03); yakin(kutu(konturlar(r[2])), [10, 0, 50, 0], 0.03);
  assert.equal(new Set(r.map((s) => s.id)).size, 3);
  const ust = kirp(S, [0, 10]); // çemberin üst yarısı
  yakin(kutu(konturlar(ust[0])), [-10, -10, 10, 0], 0.03); assert.equal(konturlar(ust[0])[0].closed, false);
  const alt = kirp(S, [0, -10]); yakin(kutu(konturlar(alt[0])), [-10, 0, 10, 10], 0.03);
});
test('kırpma: kesişimi olmayan şekil tümden silinir, delikli parçada öbür konturlar kalır', () => {
  assert.equal(kirp([{ id: 1, type: 'circle', x: 0, y: 0, d: 20 }], [10, 0]).length, 0);
  const r = kirp([{ id: 4, type: 'flans', x: 0, y: 0, D: 200, d: 80, n: 4, hd: 18, pcd: 145 }], [40, 0]);
  assert.equal(r.length, 1); assert.equal(konturlar(r[0]).length, 5);
});
test('kırpma: iki dikdörtgenden tek dış hat', () => {
  let S = [{ id: 1, type: 'rect', x: 0, y: 0, w: 50, h: 50, r: 0 }, { id: 2, type: 'rect', x: 30, y: 30, w: 50, h: 50, r: 0 }];
  S = kirp(kirp(S, [50, 40]), [30, 40]);
  assert.equal(S.length, 2); assert.ok(S.every((s) => s.type === 'path' && !s.closed));
  yakin([S.reduce((t, s) => t + boy(konturlar(s)[0]), 0)], [320], 1e-6);
});
test('yuvarlama', () => {
  const k = { pts: [[0, 0], [50, 0], [50, 50], [0, 50]], closed: true }, y = yuvarla(k, 2, 10);
  const yay = y.pts.slice(2, -1); yay.forEach((p) => assert.ok(Math.abs(uzak(p, [40, 40]) - 10) < 0.01));
  yakin(yay[0], [50, 40], 0.01); yakin(yay[yay.length - 1], [40, 50], 0.01);
  assert.equal(yuvarla(k, 0, 5).closed, true);
  assert.throws(() => yuvarla(k, 0, 60), DuzenlemeHatasi);
  assert.throws(() => yuvarla({ pts: [[0, 0], [5, 0], [9, 0]], closed: false }, 1, 1), DuzenlemeHatasi);
  assert.throws(() => yuvarla({ pts: [[0, 0], [5, 0], [9, 5]], closed: false }, 0, 1), DuzenlemeHatasi);
  const ic = yuvarla({ pts: [[0, 0], [50, 0], [50, 20], [20, 20], [20, 50], [0, 50]], closed: true }, 3, 5); // iç köşe
  assert.ok(ic.pts.some((p) => Math.abs(uzak(p, [25, 25]) - 5) < 0.01));
});
test('çevirme ve aynalama ölçüleri korur, geri döner', () => {
  const S = [{ type: 'plaka', x: 3, y: 4, w: 200, h: 120, r: 10, hd: 14, off: 25 }, { type: 'slot', a: [0, 0], b: [20, 5], w: 6 }, { type: 'text', x: 1, y: 2, metin: 'Ab', h: 20 }, { type: 'path', closed: false, pts: [[0, 0], [9, 4]] }];
  for (const s of S) {
    const c = konturlar(s), d = (q) => konturlar(q).flatMap((k) => k.pts).flat();
    yakin(d(cevir(cevir(s, 37, [10, 20]), -37, [10, 20])), d(s));
    for (const e of ['x', 'y']) {
      const a = aynala(cevir(s, 30, [0, 0]), e, [7, 9]), bekle = konturlar(cevir(s, 30, [0, 0])).flatMap((k) => k.pts).map(([x, y]) => (e === 'x' ? [14 - x, y] : [x, 18 - y])).flat();
      if (s.type === 'slot') yakin(kutu(konturlar(a)), kutu([{ pts: bekle.flatMap((v, i) => (i % 2 ? [] : [[v, bekle[i + 1]]])) }])); // nokta sırası değişir
      else yakin(d(a), bekle);
    }
    assert.equal(c.length, konturlar(cevir(s, 45, [0, 0])).length);
  }
  assert.equal(cevir(S[0], 37, [0, 0]).w, 200);
});
test('Türkçe yazı', () => {
  const m = 'ĞÜŞİÖÇ ığüşöç', c = yaziKonturu(m, 50);
  assert.deepEqual(eksikHarfler(m), []); assert.deepEqual(eksikHarfler('a漢'), ['漢']);
  for (const h of m.replace(' ', '')) assert.ok(yaziKonturu(h, 50).length >= 1, h);
  const H = kutu(yaziKonturu('H', 50)); assert.ok(Math.abs(H[3] - H[1] - 50) < 0.5);
  assert.ok(c.every((k) => k.closed));
  const r = coz([{ id: 1, type: 'text', x: 0, y: 0, metin: 'OB', h: 50 }]); assert.deepEqual([r.dislar.length, r.delikler.length, r.cakisan.length], [2, 3, 0]);
  for (const h of 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZabcçdefgğhıijklmnoöprsştuüvyz0123456789') assert.equal(coz([{ id: 1, type: 'text', x: 0, y: 0, metin: h, h: 50 }]).cakisan.length, 0, h);
});
