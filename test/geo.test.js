import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { konturlar, tasi, kutu, cember, yayNoktalari } from '../src/geo/sekil.js';
import { coz, bosluklariKapat, birlestir, yakinCiftler } from '../src/geo/analiz.js';
import { ORNEKLER } from './ornekler.js';

const C = (id, x, y, d) => ({ id, type: 'circle', x, y, d });
const R = (id, x, y, w, h) => ({ id, type: 'rect', x, y, w, h, r: 0 });

test('Ø100 çemberin kiriş hatası en çok 0,02', () => {
  const p = cember(0, 0, 100).pts;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; assert.ok(50 - Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) <= 0.0201); });
});
test('bütün türler kontur verir ve taşınır', () => {
  const S = [{ type: 'path', pts: [[0, 0], [9, 0], [9, 9]], closed: true }, { type: 'import', cs: [cember(5, 5, 4)] }, R(1, 0, 0, 10, 5), C(1, 3, 3, 6),
    { type: 'slot', a: [0, 0], b: [20, 0], w: 6 }, { type: 'arc', x: 0, y: 0, r: 5, b0: 0, b1: 90 }, { type: 'flans', x: 0, y: 0, D: 200, d: 80, n: 4, hd: 18, pcd: 145 },
    { type: 'plaka', x: 0, y: 0, w: 200, h: 120, r: 10, hd: 14, off: 25 }, { type: 'berkitme', x: 0, y: 0, w: 120, h: 120, c: 20 }, { type: 'kosebent', x: 0, y: 0, w: 150, h: 150, t: 50 }];
  for (const s of S) {
    const a = kutu(konturlar(s)), b = kutu(konturlar(tasi(s, 7, -3)));
    [7, -3, 7, -3].forEach((d, i) => assert.ok(Math.abs(b[i] - a[i] - d) < 1e-9, s.type));
  }
  assert.equal(konturlar(S[6]).length, 6);
  assert.equal(konturlar(S[7]).length, 5);
});
test('iç içe üç kontur: dış, delik, dış', () => {
  const r = coz([C(1, 0, 0, 100), C(2, 0, 0, 60), C(3, 0, 0, 20)]);
  assert.deepEqual([r.dislar.map((o) => o.sekilId), r.delikler.map((o) => o.sekilId), r.cakisan.length], [[1, 3], [2], 0]);
  assert.deepEqual(r.dislar.map((o) => o.derinlik), [0, 2]);
});
test('çakışmalar', () => {
  const c = (...s) => coz(s).cakisan.map((o) => o.sekilId).sort();
  assert.deepEqual(c(R(1, 0, 0, 50, 50), R(2, 30, 30, 50, 50)), [1, 2]);
  assert.deepEqual(c(R(1, 0, 0, 50, 50), R(2, 60, 0, 50, 50)), []);
  assert.deepEqual(c(R(1, 0, 0, 50, 50), R(2, 50, 0, 50, 50)), [1, 2], 'kenar kenara');
  assert.deepEqual(c(C(1, 0, 0, 40), C(2, 0, 0, 40)), [1, 2], 'üst üste');
  assert.deepEqual(c({ id: 1, type: 'path', closed: true, pts: [[0, 0], [10, 10], [10, 0], [0, 10]] }), [1], 'sekiz');
  assert.deepEqual(c({ id: 1, type: 'path', closed: true, pts: [[0, 0], [10, 0], [10, 10], [10, 0], [0, 5]] }), [1], 'katlanan');
});
test('kerften yakın parçalar bulunur', () => {
  assert.equal(yakinCiftler([cember(0, 0, 10), cember(11, 0, 10)], 1.4).size, 1);
  assert.equal(yakinCiftler([cember(0, 0, 10), cember(12, 0, 10)], 1.4).size, 0);
});
test('alanı olmayan kapalı çizgi açık sayılır, kaybolmaz', () => {
  const r = coz([{ id: 1, type: 'path', closed: true, pts: [[0, 0], [10, 0]] }]);
  assert.equal(r.acik.length, 1);
});
test('boşluk kapatma', () => {
  const p = (bos) => [{ id: 1, type: 'path', closed: false, pts: [[0, 0], [50, 0], [50, 50], [0, 50], [0, bos]] }];
  assert.equal(bosluklariKapat(p(0.8)).sayi, 1);
  assert.equal(coz(bosluklariKapat(p(0.8)).sekiller).acik.length, 0);
  assert.equal(bosluklariKapat(p(1.2)).sayi, 0);
  const iki = bosluklariKapat([{ id: 1, type: 'path', closed: false, pts: [[0, 0], [50, 0], [50, 50]] }, { id: 2, type: 'path', closed: false, pts: [[0, 0.5], [0, 50.5], [49.6, 50]] }, C(3, 25, 20, 5)]);
  assert.equal(iki.sayi, 1);
  assert.deepEqual([coz(iki.sekiller).dislar.length, coz(iki.sekiller).delikler.length], [1, 1]);
});
test('kısa son kenar yutulmaz', () => {
  const r = birlestir([[[0, 0], [50, 0]], [[50, 0], [50, 50]], [[50, 50], [0.8, 0]], [[0.8, 0], [0, 0]]], 1);
  assert.equal(r.length, 1); assert.equal(r[0].closed, true); assert.equal(r[0].kaynak.length, 4);
});
test('ayrım eski programdaki depths ile aynı', () => {
  const w = {}; vm.runInNewContext(readFileSync(new URL('../motor/legacy/js/plazma-geom.js', import.meta.url), 'utf8'), { window: w });
  for (const [ad, o] of Object.entries(ORNEKLER)) {
    const cs = [...o.delikler, ...o.dislar], r = coz(cs.map((k, i) => ({ id: i, type: 'path', ...k })));
    assert.equal(r.cakisan.length + r.acik.length, 0, ad);
    const eski = w.PlazmaGeom.depths(cs.map((k) => [...k.pts, k.pts[0]].map(([x, y]) => ({ x, y }))));
    const yeni = []; [...r.delikler, ...r.dislar].forEach((q) => { yeni[q.sekilId] = q.derinlik; });
    assert.deepEqual(yeni, [...eski], ad);
    assert.equal(r.delikler.length, o.delikler.length, ad);
  }
});
test('5.000 kontur 1 sn içinde çözülür', () => {
  const S = []; for (let i = 0; i < 5000; i++) S.push({ id: i, type: 'import', cs: [cember((i % 100) * 30, Math.floor(i / 100) * 30, 20)] });
  const t = performance.now(); assert.equal(coz(S).dislar.length, 5000); assert.ok(performance.now() - t < 1000, String(performance.now() - t));
});
