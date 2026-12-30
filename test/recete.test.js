import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hazirReceteler, dogrula, recetelerOku } from '../src/recete.js';
import { hazirAyar, ayarDogrula, ayarOku } from '../src/ayar.js';
import { Belge, belgeOku } from '../src/belge.js';
import { hazirla, parcayaGirenler } from '../src/hazirlik.js';
import { uret } from '../motor/uret.js';
import { cember } from '../src/geo/sekil.js';
import { RECETE, AYAR } from './ornekler.js';

test('14 hazır reçete eski tabloyla aynı ve geçerli', () => {
  const m = readFileSync(new URL('../motor/legacy/js/plazma-material.js', import.meta.url), 'utf8'), eski = new Function('return ' + /var DEFAULTS = (\[[\s\S]*?\n  \])\.map/.exec(m)[1])();
  assert.equal(eski.length, 14); assert.deepEqual(hazirReceteler().map((r) => Object.values(r)), eski);
  hazirReceteler().forEach((r) => assert.equal(dogrula(r), null, r.ad)); assert.equal(recetelerOku(hazirReceteler()).length, 14);
});
test('sınır dışı reçete reddedilir', () => {
  for (const [k, v] of [['ad', ' '], ['kerf', 0.29], ['kerf', 5.1], ['hiz', 99], ['hiz', 15001], ['delmeZ', 1.4], ['kesimZ', 0], ['delmeSn', -0.1], ['delmeSn', 10.1], ['leadin', -1], ['leadin', 20.1], ['hiz', NaN], ['kerf', ''], ['kalinlik', 0]]) assert.ok(dogrula({ ...RECETE, [k]: v }), k + ' ' + v);
  for (const [k, v] of [['kerf', 0.3], ['kerf', 5], ['hiz', 100], ['hiz', 15000], ['delmeZ', 1.5], ['delmeSn', 0.1], ['leadin', 0], ['leadin', 20]]) assert.equal(dogrula({ ...RECETE, ...(k === 'kerf' ? { leadin: 0 } : {}), [k]: v }), null, k + ' ' + v);
  assert.throws(() => recetelerOku([])); assert.throws(() => recetelerOku([{ id: 'a' }]));
});
test('ayar: köşe seçilmeden geçmez', () => {
  assert.equal(hazirAyar().kose, null); assert.ok(ayarDogrula(hazirAyar())); assert.equal(ayarDogrula({ ...hazirAyar(), kose: 'fl' }), null);
  assert.ok(ayarDogrula({ ...hazirAyar(), kose: 'fl', prob: 'G0 Z0' })); assert.throws(() => ayarOku({ kose: 'xx' })); assert.throws(() => ayarOku('a'));
});
test('belge: geri al, yinele, bozuk dosya', () => {
  const b = new Belge(); b.ekle([{ type: 'circle', x: 0, y: 0, d: 10 }]); b.seciliyi((s) => ({ ...s, d: 20 }));
  b.geriAl(); assert.equal(b.sekiller[0].d, 10); b.yinele(); assert.equal(b.sekiller[0].d, 20); b.geriAl(); b.geriAl(); assert.equal(b.sekiller.length, 0); b.geriAl();
  assert.ok(belgeOku(JSON.parse(JSON.stringify({ surum: 1, sekiller: [{ id: 1, type: 'circle', x: 0, y: 0, d: 10 }] }))));
  for (const v of [null, {}, { surum: 2, sekiller: [] }, { surum: 1, sekiller: [{ id: 1, type: 'yok' }] }, { surum: 1, sekiller: [{ id: 1, type: 'circle', x: 0, y: 0 }] }, { surum: 1, sekiller: [{ id: 1, type: 'circle', x: 0, y: 0, d: 1 }, { id: 1, type: 'circle', x: 0, y: 0, d: 1 }] }]) assert.throws(() => belgeOku(v));
});
const C = (id, x, y, d) => ({ id, type: 'circle', x, y, d }), h = (s, r = RECETE, a = AYAR) => hazirla(s, r, a, async (i) => uret(i));
test('hazırlık: temiz iş', async () => {
  const s = await h([C(1, 0, 0, 100), C(2, 0, 0, 30)]);
  assert.equal(s.engel, undefined, s.engel); assert.deepEqual([s.parca, s.kesimler.map((k) => k.delik)], [1, [true, false]]);
  const kenar = Math.PI * (101.4 + 28.6); // artı iki giriş yayı ve iki bindirme
  assert.ok(s.uzunluk > kenar + 2 && s.uzunluk < kenar + 2 * (1.5 * Math.PI + 1) + 0.1, String(s.uzunluk));
  assert.ok(Math.abs(s.saniye - (s.uzunluk / RECETE.hiz * 60 + 2 * RECETE.delmeSn)) < 0.01, String(s.saniye)); assert.ok(s.kesimler.every((k) => k.giris >= 2)); // iniş hızı kesim hızı sanılmasın
  s.kesimler[1].yol.slice(s.kesimler[1].giris).forEach((p) => assert.ok(Math.abs(Math.hypot(...p) - 50.7) < 0.05)); // çizimin üstüne oturuyor
});
test('hazırlık: engeller G-code vermez', async () => {
  const e = async (re, ...a) => { const s = await h(...a); assert.match(s.engel ?? '', re); assert.equal(s.gcode, undefined); return s; };
  assert.equal((await e(/açık/, [{ id: 1, type: 'path', closed: false, pts: [[0, 0], [9, 0]] }])).acik, true);
  assert.equal((await e(/değen/, [C(1, 0, 0, 50), C(2, 30, 0, 50)])).konturlar.length, 2);
  assert.equal((await e(/küçük/, [C(1, 0, 0, 50), C(2, 0, 0, 1.2)])).konturlar.length, 1);
  await e(/yakın/, [C(1, 0, 0, 50), C(2, 51, 0, 50)]); await e(/yok/, []); await e(/sac/, [C(1, 0, 0, 50)], null); await e(/köşe/, [C(1, 0, 0, 50)], RECETE, hazirAyar());
  await e(/Güvenli/, [C(1, 0, 0, 50)], RECETE, { ...AYAR, guvenliZ: 3 }); await e(/Prob/, [C(1, 0, 0, 50)], RECETE, { ...AYAR, prob: AYAR.prob + '\nM5' });
});
test('girişi komşu parçaya giren kesim yakalanır', async () => {
  // 10 mm giriş, parçalar 3 mm arayla sıkışık: en az biri komşuya girer
  const S = []; for (let i = 0; i < 9; i++) S.push({ id: i + 1, type: 'rect', x: (i % 3) * 53, y: Math.floor(i / 3) * 53, w: 50, h: 50, r: 0 });
  const s = await h(S, { ...RECETE, leadin: 10 }); assert.match(s.engel ?? '', /kenarını yiyor/); assert.equal(s.gcode, undefined);
  assert.deepEqual(parcayaGirenler([[[60, 5]], [[5, 5]], [[25, 25]]], [{ kontur: cember(25, 25, 40) }, { kontur: cember(25, 25, 10) }]), []);
  assert.deepEqual(parcayaGirenler([[[60, 5]], [[25, 40]]], [{ kontur: cember(25, 25, 40) }]), [1]);
});
