// Bağımsız doğrulama: aynı parçanın kesim yolunu FreeCAD de üretir, iki G-code geometrik karşılaştırılır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { karsilastir, FC_VAR } from './fc.js';
import { uret } from '../motor/uret.js';
import { dondurIs, dondurNokta } from '../src/makine/donus.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';

const atla = FC_VAR ? false : 'FreeCAD kurulu değil: bağımsız doğrulama YAPILMADI';
const SINIR = 0.05;
const R10 = { ...RECETE, kalinlik: 10, kerf: 1.8, hiz: 1200, leadin: 6 };
const is = (ad, o, recete, kose) => ({ ad, kerf: recete.kerf, ...o, ...uret({ ...o, recete, ayar: { ...AYAR, kose } }) });

test('bütün örnekler FreeCAD ile en çok 0,05 mm', { skip: atla }, async (t) => {
  // Kesilemeyen birleşimler ayrıca bildirilir: 10 mm reçetenin kerfi (1,8) 1 mm çentiğe girmez, dış kontur yine kapanır
  const isler = Object.entries(ORNEKLER).flatMap(([ad, o]) => [is(ad + ' 4mm fl', o, RECETE, 'fl'), is(ad + ' 10mm fr', o, R10, 'fr')]);
  const n = 4, pay = Array.from({ length: n }, (_, i) => isler.filter((_, k) => k % n === i));
  const sonuc = (await Promise.all(pay.map(karsilastir))).flat();
  assert.equal(sonuc.length, isler.length);
  for (const r of sonuc) t.diagnostic(`${r.ad}: ${r.biz} kontur, ${r.gidis?.toFixed(4)} / ${r.donus?.toFixed(4)} mm ${r.hata ?? ''}`);
  for (const r of sonuc) {
    assert.equal(r.hata, undefined, r.ad); assert.equal(r.biz, r.fc, r.ad);
    assert.ok(r.gidis <= SINIR && r.donus <= SINIR, `${r.ad}: ${r.gidis} / ${r.donus}`);
    assert.deepEqual(r.delme, [], r.ad + ': delme parçanın içinde');
  }
});

test('denetim bozuk G-code\'u yakalar', { skip: atla }, async () => {
  const o = ORNEKLER.plaka, iyi = is('iyi', o, RECETE, 'fl');
  const L = is('L', ORNEKLER.kosebent, RECETE, 'fl'); // çemberin yarısını çevirmek yine çember verir; kanal ucu öyle değil
  const kayik = iyi.gcode.replace(/Y9\.3000/g, 'Y9.5000');
  const ters = L.gcode.replace(/^G3 (.*)$/gm, (l, x) => (/lead-in/.test(l) ? l : 'G2 ' + x));
  const blok = iyi.gcode.split(/(?=^G0 Z10)/m), silik = [...blok.slice(0, 1), ...blok.slice(3)].join('');
  // yanlış tarafa öteleme: delik dıştan
  const yanlis = uret({ delikler: [], dislar: [...o.delikler, ...o.dislar], recete: RECETE, ayar: AYAR }).gcode;
  assert.notEqual(ters, L.gcode);
  for (const g of [kayik, silik, yanlis]) assert.notEqual(g, iyi.gcode);
  const isler = [iyi, { ...iyi, ad: 'kayik', gcode: kayik }, { ...L, ad: 'ters', gcode: ters }, { ...iyi, ad: 'silik', gcode: silik }, { ...iyi, ad: 'yanlis', gcode: yanlis }];
  const r = (await Promise.all(isler.map((i) => karsilastir([i])))).flat();
  const temiz = (q) => !q.hata && q.biz === q.fc && q.gidis <= SINIR && q.donus <= SINIR && !q.delme.length;
  assert.deepEqual(r.map(temiz), [true, false, false, false, false], JSON.stringify(r));
});

test('sac açısıyla dönen G-code: FreeCAD dönmüş parçayı kesince aynı yol', { skip: atla }, async () => {
  const isler = [['plaka', 'fl', 3.7], ['kosebent', 'fr', -12.4], ['balik', 'fl', 0.8]].filter(([a]) => ORNEKLER[a]).map(([a, kose, derece]) => {
    const s = is(a + ' ' + derece, ORNEKLER[a], RECETE, kose), k = [-s.kayma[0], -s.kayma[1]], don = (q) => (q.fc ? { fc: { c: [...dondurNokta(q.fc.c.slice(0, 2), derece, k), q.fc.c[2]] } } : { pts: q.pts.map((p) => dondurNokta(p, derece, k)) });
    return { ...s, gcode: dondurIs(s.gcode, derece).text, delikler: s.delikler.map(don), dislar: s.dislar.map(don) };
  });
  const yanlis = { ...isler[0], ad: 'ters', gcode: dondurIs(is('x', ORNEKLER.plaka, RECETE, 'fl').gcode, -3.7).text }; // ters yöne dönen yakalanmalı
  const r = (await Promise.all([...isler, yanlis].map((i) => karsilastir([i])))).flat(), temiz = (q) => !q.hata && q.biz === q.fc && q.gidis <= SINIR && q.donus <= SINIR && !q.delme.length;
  assert.deepEqual(r.map(temiz), [...isler.map(() => true), false], JSON.stringify(r));
});
