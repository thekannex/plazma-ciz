import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canResumeAtPoint, buildResume } from '../src/makine/tablet/gcode/resume.js';
import { probDenetle } from '../src/ayar.js';
import { temel, etkin, kalici, gecerli, AYAR_ALANLARI } from '../src/kesimayar.js';
import { hazirReceteler } from '../src/recete.js';
import { hazirAyar } from '../src/ayar.js';
import { Belge, belgeOku } from '../src/belge.js';
import { hazirla } from '../src/hazirlik.js';
import { uret } from '../motor/uret.js';
import { interpret } from '../src/tablet/interp.js';
import { ORNEKLER } from './ornekler.js';

const R = hazirReceteler().find((r) => r.id === 'm4'), A = { ...hazirAyar(), kose: 'fl' };
// kullanıcının en iyi kesimi (19 Aralık)
const IYI = { hiz: 2650, kesimZ: 1.5, delmeZ: 3, delmeSn: 1.5, kafa: -2 };
const sekil = ORNEKLER.plaka, S = [...sekil.dislar, ...sekil.delikler].map((k, i) => ({ id: i + 1, type: 'path', ...k }));

test('değişmeyen ayar reçetedeki değerdir', () => {
  const t = temel(R, A); assert.equal(t.hiz, 4000); assert.equal(t.kafa, -2); assert.equal(t.probHiz, 60); assert.equal(t.girisTur, 'arc'); assert.equal(t.guvenliZ, 10);
  const e = etkin(R, A, {}); assert.equal(e.hata, null); assert.equal(e.recete.hiz, 4000); assert.equal(e.ayar.prob, A.prob);
});
test('değişen ayar reçeteyi ve makine ayarını bozmadan uygulanır', () => {
  const r0 = structuredClone(R), a0 = structuredClone(A), e = etkin(R, A, { ...IYI, probHiz: 90, kafa: -3.5 });
  assert.equal(e.hata, null); assert.equal(e.recete.hiz, 2650); assert.match(e.ayar.prob, /G38\.2 Z-50 F90/); assert.match(e.ayar.prob, /G10 L20 P1 Z-3\.5/); assert.deepEqual(R, r0); assert.deepEqual(A, a0);
});
test('sınır dışı değer reddedilir ve hangi alan olduğu söylenir', () => {
  for (const [k, v] of [['hiz', 50], ['kerf', 0], ['kesimZ', 0.1], ['delmeZ', 1], ['delmeSn', 0], ['guvenliZ', 2], ['delikHizi', 5], ['bindirme', 40], ['probHiz', 5], ['kafa', 30], ['hiz', NaN], ['girisTur', 'x'], ['yon', 'x']]) assert.ok(etkin(R, A, { [k]: v }).hata, k + ' ' + v);
  assert.match(etkin(R, A, { delmeZ: 12, guvenliZ: 10 }).hata, /Güvenli/);
});
test('giriş yok seçilince giriş boyu 0 sayılır', () => { assert.equal(etkin(R, A, { girisTur: 'off' }).recete.leadin, 0); assert.equal(etkin(R, A, { girisTur: 'off' }).hata, null); });
test('kalıcı yazma: sac değerleri reçeteye, kafa ve prob makine ayarına', () => {
  const k = kalici(R, A, { hiz: 2650, girisTur: 'straight', kafa: -3, guvenliZ: 15 });
  assert.equal(k.recete.hiz, 2650); assert.equal(k.recete.girisTur, 'straight'); assert.equal(k.recete.ad, R.ad); assert.match(k.ayar.prob, /Z-3$/); assert.equal(k.ayar.guvenliZ, 15); assert.equal(k.ayar.hiz, undefined);
  const g = kalici(R, A, { girisTur: 'off' }); assert.equal(g.recete.leadin, 0);
});
test('elle yazılmış iki kademeli prob: iki hız ayrı değişir, dokunulmazsa metin aynı', () => {
  const a = { ...A, prob: 'G91\nG38.2 Z-50 F300\nG0 Z2\nG38.2 Z-5 F60\nG90\nG10 L20 P1 Z-2' }, t = temel(R, a); assert.deepEqual([t.probTur, t.probHizli, t.probHiz], ['iki', 300, 60]); assert.equal(etkin(R, a, { hiz: 2000 }).ayar.prob, a.prob);
  assert.equal(etkin(R, a, { probHiz: 40 }).ayar.prob, a.prob.replace('F60', 'F40')); assert.equal(etkin(R, a, { probHizli: 250 }).ayar.prob, a.prob.replace('F300', 'F250')); assert.equal(etkin(R, a, { probTur: 'tek' }).ayar.prob, A.prob);
  assert.match(etkin(R, a, { probHizli: 5 }).hata, /F10/); const uc = { ...A, prob: a.prob.replace('G90', 'G0 Z1\nG38.2 Z-3 F30\nG90') }; assert.equal(temel(R, uc).probTur, null); assert.equal(etkin(R, uc, { probHiz: 99, probTur: 'iki' }).ayar.prob, uc.prob);
});
test('tek kademeden iki kademeye geçiş ve geri dönüş', () => {
  const e = etkin(R, A, { probTur: 'iki', probHizli: 240, probHiz: 50, kafa: -4 }); assert.equal(e.hata, null); assert.equal(e.ayar.prob, 'G91\nG38.2 Z-50 F240\nG0 Z6\nG91 G38.2 Z-50 F50\nG90\nG10 L20 P1 Z-4'); assert.equal(probDenetle(e.ayar.prob), null);
  assert.equal(etkin(R, e.ayar, { probTur: 'tek', kafa: -2, probHiz: 60 }).ayar.prob, A.prob); assert.equal(etkin(R, A, { probHizli: 240 }).ayar.prob, A.prob); assert.equal(gecerli('probHizli', temel(R, A), {}), false); assert.equal(gecerli('probHizli', temel(R, A), { probTur: 'iki' }), true);
  const y = { ...A, prob: 'G91 G38.2 Z-40 F80 ; ölç\nG90\nG10 L20 P1 Z-2' }; assert.equal(etkin(R, etkin(R, y, { probTur: 'iki' }).ayar, { probTur: 'tek' }).ayar.prob, y.prob);
});
test('iki kademeli prob: G-code denetimden geçer, noktadan devam yalnız yavaş ölçer', async () => {
  const e = etkin(R, A, { ...IYI, probTur: 'iki', probHizli: 240, probHiz: 50 }), s = await hazirla(S, e.recete, e.ayar, async (i) => uret(i)); assert.equal(s.engel, undefined, s.engel); assert.equal(s.gcode.match(/G38\.2 Z-50 F240/g).length, 5); assert.equal(s.gcode.match(/G91 G38\.2 Z-50 F50/g).length, 5);
  const P = interpret(s.gcode), c = P.contours[1], line = c.firstCutLine + 2, stop = { kind: 'cut', gapOk: true, line, contour: 1, point: P.lines[line].to.slice(0, 2) }; assert.ok(canResumeAtPoint(P, stop)); const r = buildResume(s.gcode, P, stop, 'point'), ilk = r.text.slice(0, r.text.indexOf('M3S1000')); assert.match(ilk, /G91 G38\.2 Z-50 F50/); assert.doesNotMatch(ilk, /F240/);
});
test('ayarlar çizimle saklanır, sac değişince silinir', () => {
  const b = new Belge(); b.yukle({ surum: 1, sekiller: S, receteId: 'm4' }); b.kesimAyarla({ hiz: 2650 }); assert.ok(b.kirli); const v = belgeOku(JSON.parse(JSON.stringify(b.json()))), c = new Belge(); c.yukle(v); assert.deepEqual(c.kesim, { hiz: 2650 });
  c.receteSec('m5'); assert.deepEqual(c.kesim, {}); b.yukle({ surum: 1, sekiller: [] }); assert.deepEqual(b.kesim, {});
  assert.throws(() => belgeOku({ surum: 1, sekiller: [], kesim: { hiz: 'x' } })); assert.throws(() => belgeOku({ surum: 1, sekiller: [], kesim: { bilinmeyen: 1 } }));
});
test('kesim sürerken belge kilitli', () => {
  const b = new Belge(); b.yukle({ surum: 1, sekiller: S, receteId: 'm4' }); let n = 0; b.addEventListener('kilitli', () => n++); b.kilit = true;
  b.sec([1]); b.sil(); b.receteSec('m5'); b.kesimAyarla({ hiz: 1 }); b.onizle([]); b.yukle({ sekiller: [] }); b.cogalt(); assert.equal(b.sekiller.length, S.length); assert.equal(b.receteId, 'm4'); assert.deepEqual(b.kesim, {}); assert.ok(n >= 5);
});
test('her giriş türü ve yönde G-code denetimden geçer, değerler satırlara yazılır', async () => {
  for (const girisTur of ['arc', 'straight', 'off']) for (const yon of ['std', 'rev']) for (const ek of [{}, { bindirme: 0 }]) {
    const e = etkin(R, A, { ...IYI, girisTur, yon, kafa: -3, probHiz: 90, guvenliZ: 14, delikHizi: 50, ...ek }), s = await hazirla(S, e.recete, e.ayar, async (i) => uret(i)); assert.equal(s.engel, undefined, girisTur + yon + JSON.stringify(ek) + ': ' + s.engel);
    const P = interpret(s.gcode); assert.equal(P.contours.length, 5); assert.match(s.gcode, /G4 P1\.5/); assert.match(s.gcode, /G38\.2 Z-50 F90/); assert.match(s.gcode, /G10 L20 P1 Z-3/); assert.match(s.gcode, /G0 Z14/); assert.match(s.gcode, /F2650/);
  }
});
test('yön ters seçilince kesim yönü gerçekten döner', async () => {
  const alan = (y) => y.reduce((t, p, i) => { const q = y[(i + 1) % y.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0), isaret = async (yon) => { const e = etkin(R, A, { yon }), s = await hazirla(S, e.recete, e.ayar, async (i) => uret(i)); return s.kesimler.map((k) => Math.sign(alan(k.yol))); };
  const a = await isaret('std'), b = await isaret('rev'); assert.deepEqual(b, a.map((v) => -v));
});
test('alan listesi benzersiz', () => { assert.equal(new Set(AYAR_ALANLARI.map((a) => a.k)).size, AYAR_ALANLARI.length); });

test('kafa ofseti kesim yüksekliğini saca değdirmez', () => { for (const [k, ok] of [[-2, true], [0, true], [2, false], [5, false]]) assert.equal(!etkin(R, A, { kafa: k }).hata, ok, 'kafa ' + k); });
