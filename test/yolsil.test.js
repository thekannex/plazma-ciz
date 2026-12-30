// Seçilen kesim yolunu silmek: çizgi çizimde kalır, G-code'a girmez, geri gelir
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { hazirla } from '../src/hazirlik.js'; import { uret } from '../motor/uret.js'; import { interpret } from '../src/tablet/interp.js'; import { belgeOku } from '../src/belge.js';
import { ozel, ozYaz, silmeyiKaldir } from '../src/sekilayar.js'; import { tasi } from '../src/geo/sekil.js'; import { cevir } from '../src/geo/duzenle.js';
import { parcaBul, girisleriBul, sacSekilleri } from '../src/yerlesim.js'; import { RECETE, AYAR } from './ornekler.js';
const U = async (i) => uret(i), h = (s, r = {}, sac = null) => hazirla(s, { ...RECETE, ...r }, AYAR, U, sac), iyi = (s) => { assert.equal(s.engel, undefined, s.engel); return s; };
const FL = { id: 1, type: 'flans', x: 0, y: 0, D: 200, d: 80, n: 4, hd: 18, pcd: 144 }, D = (id, d, x = 0) => ({ id, type: 'circle', x, y: 0, d }), sil = (s, ...n) => n.reduce((q, no) => ozYaz(q, no, { ...ozel(q, no, 't'), sil: true }, 't'), s);
const yol = (s, id, no) => s.kesimler.find((k) => k.sekilId === id && k.konturNo === no), sayi = (s) => interpret(s.gcode).contours.length, ayni = (a, b) => a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 2e-3), enR = (k) => Math.max(...k.yol.slice(k.giris).map((p) => Math.hypot(...p)));

test('silinen delik kesilmez, ötekiler aynen kalır; geri gelince G-code eskisiyle aynı', async () => {
  const a = iyi(await h([FL])), S = sil(FL, 1, 3), b = iyi(await h([S])); assert.equal(a.kesimler.length, 6); assert.equal(b.kesimler.length, 4); assert.equal(sayi(b), 4); assert.ok(!yol(b, 1, 1) && !yol(b, 1, 3)); assert.deepEqual(b.uyarilar, []); assert.equal(b.kesilmeyen.length, 0);
  for (const k of b.kesimler) assert.ok(ayni(k.yol, yol(a, 1, k.konturNo).yol)); assert.ok(b.uzunluk < a.uzunluk && b.parca === 1);
  assert.equal(iyi(await h([silmeyiKaldir(S)])).gcode, a.gcode);
});
test('dış kenar silinince delik yine delik ölçüsünde kesilir', async () => { const a = iyi(await h([FL])), b = iyi(await h([sil(FL, 0)])); assert.equal(b.kesimler.length, 5); assert.equal(b.parca, 0); assert.ok(Math.abs(enR(yol(b, 1, 1)) - enR(yol(a, 1, 1))) < 2e-3); assert.ok(enR(yol(b, 1, 1)) < 40 && yol(b, 1, 1).delik); });
test('hepsi silinince kesim durur', async () => { assert.match((await h([sil(FL, 0, 1, 2, 3, 4, 5)])).engel, /Bütün kesim yolları silinmiş/); });
test('silinen deliğin içindeki parça için uyarılır', async () => { const s = await h([D(1, 300), sil(D(2, 200), 0), D(3, 100)]); assert.equal(iyi(s).kesimler.length, 2); assert.match(s.uyarilar.join(), /iz bırakır/); assert.deepEqual(iyi(await h([D(1, 300), D(2, 200), sil(D(3, 100), 0)])).uyarilar, []); });
test('silinen parça, bitişiğindekini engellemez', async () => { const a = [D(1, 100), D(2, 100, 100.5)]; assert.match((await h(a)).engel, /çok yakın/); assert.equal(iyi(await h([a[0], sil(a[1], 0)])).kesimler.length, 1); });
test('silme işareti taşıma, çevirme ve dosyayla gider; sac değişince kalır; bozuk işaret reddedilir', () => {
  const s = sil(FL, 1); for (const q of [tasi(s, 5, 5), cevir(s, 30, [0, 0]), JSON.parse(JSON.stringify(s))]) assert.equal(ozel(q, 1, 'baska').sil, true); belgeOku({ surum: 1, sekiller: [s] }); assert.throws(() => belgeOku({ surum: 1, sekiller: [{ ...FL, oz: { 1: { sil: 'x' } } }] }), /bozuk/);
  assert.equal(silmeyiKaldir(s).oz, undefined); assert.deepEqual(silmeyiKaldir(sil(ozYaz(FL, 1, { d: { hiz: 900 } }, 't'), 1, 2)).oz, { 1: { sac: 't', d: { hiz: 900 } } }); assert.equal(silmeyiKaldir(FL), FL);
});
test('yerleştirilmiş bütün kopyalarda silinir; tamamı silinmiş parça ötekileri engellemez', async () => {
  const P = parcaBul([sil(FL, 1), sil({ id: 2, type: 'rect', x: 300, y: 0, w: 60, h: 40, r: 0 }, 0)]).parcalar, G = await girisleriBul(P, RECETE, AYAR, U); assert.equal(G.engel, undefined, G.engel); assert.equal(G.girisler[1].length, 5); assert.equal(G.girisler[2].length, 0);
  const halka = [[0, 0], [600, 0], [600, 400], [0, 400]], y = [{ p: 1, deg: 0, dx: 20, dy: 20 }, { p: 1, deg: 90, dx: 460, dy: 20 }, { p: 2, deg: 0, dx: 20, dy: 300 }], s = iyi(await h(sacSekilleri({ halka, yer: y }, P, G.girisler), {}, { halka, sifir: [0, 0], nokta: false, bekle: 0 })); assert.equal(s.kesimler.length, 10); assert.equal(s.parca, 2);
});
