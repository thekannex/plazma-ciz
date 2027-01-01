// Yarım kalan sacı yeniden kullanma: kesilmiş yerler dolu sayılır, yeni parçalar boş yerlere konur.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import './yazi-kur.js';
import { uret } from '../motor/uret.js'; import { yerles } from '../motor/yerles.js'; import { hazirla } from '../src/hazirlik.js'; import * as Y from '../src/yerlesim.js'; import { Raf, artikOku } from '../src/artik.js'; import { icinde, parcaUzak } from '../src/geo/sekil.js'; import { RECETE, AYAR } from './ornekler.js';
let isaret = true; globalThis.document = { body: { dataset: { adim: '1' } }, activeElement: null, createElement: () => ({ style: {}, append() {}, addEventListener() {} }), getElementById: () => ({ checked: isaret }) }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const { YerlesimEkrani } = await import('../src/ui/yerlesim.js'), { Belge } = await import('../src/belge.js'), u = async (i) => uret(i);
const PLAKA = { id: 1, type: 'plaka', x: 0, y: 0, w: 100, h: 60, r: 5, hd: 12, off: 15 };
function kur(sekiller, ayar = AYAR) {
  const belge = new Belge(); belge.yukle({ surum: 1, sekiller, receteId: RECETE.id }); let disk = '[]'; const raf = new Raf([], async (t) => { disk = t; }), hz = { etkin: { recete: RECETE, ayar }, recete: RECETE, ayar, receteler: [], goster() {}, gorunus() {}, gecersiz() {} };
  const pk = { uret: u, yerlesDur() {}, yerles: async (is) => yerles({ ...structuredClone(is), sure: 1500, sessiz: 300 }) }, y = new YerlesimEkrani({ kok: { addEventListener() {}, contains: () => false }, belge, tuval: { ciz() {} }, pk, raf, hz, bildir() {}, kesime() {}, yerlesime() {}, ekle() {}, masa: () => null, sor: async () => null }); y.rafSor = async (b, ic, v) => v;
  const kes = async () => { const k = await y.kesim(RECETE, ayar); assert.equal(k.engel, undefined, k.engel); const s = await hazirla(k.sekiller, RECETE, ayar, u, k.sac); assert.equal(s.engel, undefined, s.engel); return { s, b: { ...k.bilgi, kesim: k.kayit(s.kesimler) } }; };
  return { belge, raf, y, kes, disk: () => disk, kurSac: (w, h, adet, a = {}) => belge.yerlesimAyarla({ ...y.hal, adet, sac: { w, h }, ayar: { ...y.hal.ayar, ...a } }) };
}
// Programın denetiminden ayrı: yeni torç yolu eski kesiğin içine girmez, ona bir kerften yakın geçmez
function ayri(yeni, eski) {
  let en = Infinity; for (const a of yeni) for (const b of eski) { assert.ok(!a.yol.some((p) => icinde(p, b.yol.slice(Math.max(0, b.giris - 1)))), 'yeni kesim eski kesiğin içinde'); for (const p of a.yol) for (let i = 1; i < b.yol.length; i++) en = Math.min(en, parcaUzak(p, b.yol[i - 1], b.yol[i])); for (const p of b.yol) for (let i = 1; i < a.yol.length; i++) en = Math.min(en, parcaUzak(p, a.yol[i - 1], a.yol[i])); } return en;
}
const sonCizgi = (b, blok) => b.kesim.sira.findLastIndex(([q]) => q === blok);

test('5 parçanın 3.\'sünde durdu: 3 parça kalır, kesilen yerlere dokunmadan boş yerlere girer', async () => {
  for (const kose of ['fl', 'br']) for (const a of [{ bosluk: 5, pay: 10 }, { bosluk: 8, pay: 3 }]) {
    const k = kur([PLAKA], { ...AYAR, kose }); k.kurSac(480, 200, { 1: 5 }, a); await k.y.yerlestir(); assert.equal(k.y.hata, null, k.y.hata?.m); assert.equal(k.y.sac.yer.length, 5); const { s, b } = await k.kes(); assert.equal(b.kesim.sira.length, 25);
    const n = sonCizgi(b, 2), eski = s.kesimler.slice(0, n + 1); assert.equal(await k.y.yarimKullan(b, n, true), true); assert.equal(k.y.hal.adet[1], 3); assert.equal(k.y.hal.yeniSac, false); assert.equal(k.belge.yerlesim.sonuc, null); assert.deepEqual(k.y.hal.artik, [k.raf.liste[0].id]); assert.equal(artikOku(JSON.parse(k.disk()))[0].dolu.length >= 3, true);
    await k.y.yerlestir(); assert.equal(k.y.hata, null, k.y.hata?.m); assert.equal(k.y.sac.yer.length, 3, kose + JSON.stringify(a)); const yeni = await k.kes(); assert.ok(ayri(yeni.s.kesimler, eski) >= RECETE.kerf, `${kose}: ${ayri(yeni.s.kesimler, eski)}`);
  }
});
test('dolu sac: dokunulmamış parçaların yeri yine kullanılabilir, başlanmış parçanınki kullanılamaz', async () => {
  const k = kur([PLAKA]); k.kurSac(330, 145, { 1: 4 }); await k.y.yerlestir(); assert.equal(k.y.sac.yer.length, 4, k.y.hata?.m); const { b } = await k.kes(), n = sonCizgi(b, 1); await k.y.yarimKullan(b, n, true); assert.equal(k.y.hal.adet[1], 3); await k.y.yerlestir(); assert.equal(k.y.sac.yer.length, 2, k.y.hata?.m); assert.equal(k.belge.yerlesim.sonuc.sigmayan.length, 1);
});
test('ikinci kez yarım kalırsa boşluklar birikir; eski artık raftan düşer; bitince kalan kesik yerleri içermez', async () => {
  const k = kur([PLAKA]); k.kurSac(700, 200, { 1: 6 }); await k.y.yerlestir(); let { s, b } = await k.kes(); let n = sonCizgi(b, 0) + 1; const eski = s.kesimler.slice(0, n); await k.y.yarimKullan(b, n, false); assert.equal(k.y.hal.adet[1], 5); await k.y.yerlestir(); ({ s, b } = await k.kes()); n = sonCizgi(b, 1) + 1; eski.push(...s.kesimler.slice(0, n)); await k.y.yarimKullan(b, n, false); assert.equal(k.raf.liste.length, 1); assert.equal(k.y.hal.adet[1], 3);
  await k.y.yerlestir(); const son = await k.kes(); assert.ok(ayri(son.s.kesimler, eski) >= RECETE.kerf); if (son.b.kalan) { const x = Math.max(...eski.flatMap((q) => q.yol.map((p) => p[0]))); assert.ok(Math.max(...son.b.kalan.halka.map((p) => p[0])) <= 700 - x + 1e-6); }
});
test('yalnız delikleri kesilen parçanın gövdesi kullanılır, delikler dolu sayılır', async () => {
  const k = kur([PLAKA]); k.kurSac(300, 200, { 1: 2 }); await k.y.yerlestir(); const { s, b } = await k.kes(), r = Y.yarimSac(b.kesim, 2, false); assert.equal(r.dolu.length, 2); assert.deepEqual(r.kalan, { 1: 2 }); assert.equal(r.biten, 0); assert.equal(r.yarimParca, 1);
  for (let i = 0; i < 2; i++) assert.ok(r.dolu.some((h) => icinde(s.kesimler[i].yol.at(-1), h))); assert.equal(Y.yarimSac(b.kesim, 0, false).dolu.length, 0); assert.equal(Y.yarimSac(b.kesim, 10, false).biten, 2);
});
test('kullanıcı yeri kendisi seçtiyse: başlanmış olabilir işareti o yeri de dolu yapar; vazgeçince hiçbir şey değişmez', async () => {
  const say = async (i) => { isaret = i; const k = kur([PLAKA]); k.kurSac(300, 200, { 1: 2 }); await k.y.yerlestir(); const { b } = await k.kes(); await k.y.yarimKullan(b, 5, true, true); isaret = true; return k.raf.liste[0].dolu.length; }; assert.ok(await say(true) > await say(false));
  const k = kur([PLAKA]); k.kurSac(300, 200, { 1: 2 }); await k.y.yerlestir(); const { b } = await k.kes(), once = k.belge.yerlesim; k.y.rafSor = async () => null; assert.equal(await k.y.yarimKullan(b, 5, true), false); assert.equal(k.belge.yerlesim, once); assert.equal(k.raf.liste.length, 0);
});
test('başka kesilmemiş sac varsa onun parçaları da istenir; çizim değiştiyse adetlere dokunulmaz', async () => {
  const k = kur([PLAKA]); k.kurSac(330, 145, { 1: 7 }); await k.y.yerlestir(); assert.equal(k.belge.yerlesim.sonuc.saclar.length, 2); const { b } = await k.kes(); await k.y.yarimKullan(b, sonCizgi(b, 0) + 1, false); assert.equal(k.y.hal.adet[1], 6); assert.equal(k.y.hal.yeniSac, true);
  const q = kur([PLAKA]); q.kurSac(330, 145, { 1: 4 }); await q.y.yerlestir(); const r = await q.kes(); q.belge.sekiller = [{ ...PLAKA, w: 90 }]; await q.y.yarimKullan(r.b, 5, false); assert.equal(q.y.hal.adet[1], 4); assert.equal(q.raf.liste.length, 1);
});
test('denetimler: kesilmiş yere gelen parça kabul edilmez, kesim hazırlanmaz; bozuk kayıt okunmaz', async () => {
  const B = Y.parcaBul([PLAKA]), G = await Y.girisleriBul(B.parcalar, RECETE, AYAR, u), h = [[0, 0], [400, 0], [400, 300], [0, 300]], l = Y.kopyalar({ yer: [{ p: 1, deg: 0, dx: 100, dy: 100 }] }, B.parcalar, G.girisler), kare = (x, y, w) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]], bak = (d) => Y.denetle(l, h, { bosluk: 5, pay: 10 }, null, [d]).size;
  assert.equal(bak(kare(145, 125, 8)), 1, 'parçanın içinde'); assert.equal(bak(kare(50, 50, 250)), 1, 'parça kesiğin içinde'); assert.equal(bak(kare(190, 120, 40)), 1, 'kenarı kesiyor'); assert.equal(bak(kare(203, 120, 20)), 1, 'aralık az'); assert.equal(bak(kare(300, 220, 20)), 0);
  const sek = Y.sacSekilleri({ yer: [{ p: 1, deg: 0, dx: 100, dy: 100 }] }, B.parcalar, G.girisler), s = (d) => hazirla(sek, RECETE, AYAR, u, { halka: h, dolu: [d], sifir: [0, 0], nokta: false, bekle: 0 }); assert.match((await s(kare(190, 120, 40))).engel, /daha önce kesilmiş/); assert.match((await s(kare(50, 50, 250))).engel, /daha önce kesilmiş/); assert.equal((await s(kare(300, 220, 20))).engel, undefined);
  const A = { id: 'a', ad: 'x', halka: h, dolu: [kare(10, 10, 5)] }; assert.deepEqual(artikOku([A])[0].dolu, A.dolu); assert.throws(() => artikOku([{ ...A, dolu: [[[0, 0], [1, 'x'], [2, 2]]] }]), /bozuk/);
});
