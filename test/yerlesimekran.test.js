// Yerleşim ekranının durum hataları (bağımsız incelemede bulunanlar). Ekran yerine boş öğe, işçi yerine elle verilen sonuç.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import './yazi-kur.js';
import { uret } from '../motor/uret.js'; import { yerles } from '../motor/yerles.js'; import { hazirla } from '../src/hazirlik.js'; import * as Y from '../src/yerlesim.js'; import { kont } from '../src/belge.js'; import { ozYaz, girisNokta } from '../src/sekilayar.js'; import { RECETE, AYAR } from './ornekler.js';
globalThis.document = { body: { dataset: { adim: '1' } }, activeElement: null, createElement: () => ({ style: {}, append() {}, addEventListener() {} }) }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const { YerlesimEkrani } = await import('../src/ui/yerlesim.js'), { Belge } = await import('../src/belge.js'), u = async (i) => uret(i), R = (id, x, ek = {}) => ({ id, type: 'rect', x, y: 0, w: 80, h: 50, r: 0, ...ek }), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
function kur(sekiller) {
  const belge = new Belge(); belge.yukle({ surum: 1, sekiller, receteId: RECETE.id }); const raf = Object.assign(new EventTarget(), { liste: [], bul: () => null, sil: async () => {} }), hz = { etkin: { recete: RECETE, ayar: AYAR }, recete: RECETE, ayar: AYAR, receteler: [], goster() {}, gorunus() {}, gecersiz() { this.n = (this.n ?? 0) + 1; } };
  let b = null; const pk = { uret: u, yerlesDur() {}, yerles: (is, iyi) => new Promise((ok, red) => { b = { is, iyi, ok, red }; }) }, y = new YerlesimEkrani({ kok: { addEventListener() {}, contains: () => false }, belge, tuval: { ciz() {} }, pk, raf, hz, bildir() {}, kesime() {}, ekle() {}, masa: () => null, sor: async () => null }); y.rafSor = async () => null;
  const basla = async () => { b = null; const son = y.yerlestir(); for (let i = 0; i < 300 && !b && y.calisiyor; i++) await bekle(10); return { son, b }; }, bitir = async () => { const { son, b: q } = await basla(); q?.ok(yerles({ ...q.is, sure: 500, sessiz: 200 })); await son; }; return { belge, y, hz, basla, bitir };
}
test('yerleştirme sürerken G-code hazırlanamaz, eskisi geçersiz olur; arada kesim başlarsa söylenir', async () => {
  const k = kur([R(1, 0)]); await k.bitir(); assert.equal((await k.y.kesim(RECETE, AYAR)).engel, undefined); const n = k.hz.n ?? 0, { son, b } = await k.basla(); assert.ok(k.hz.n > n); const r = yerles({ ...b.is, sure: 500, sessiz: 200 }); b.iyi(r); assert.match((await k.y.kesim(RECETE, AYAR)).engel, /sürüyor/); k.belge.kilit = true; b.ok(r); await son; assert.match(k.y.hata.m, /kesim başladı/);
});
test('kesildi işareti geri alınca kaybolmaz', async () => { const k = kur([R(1, 0)]); await k.bitir(); const kimlik = k.belge.yerlesim.sonuc.kimlik; k.y.secili = 0; k.y.cevir(); await k.y.bitti({ kimlik, no: 0, artik: null, kalan: null }); assert.equal(k.y.kesildi({ kimlik, no: 0 }), true); k.y.geriAl(); assert.equal(k.y.kesildi({ kimlik, no: 0 }), true); });
test('adet sonradan değişince kesim adımında söylenir; adedi 0 olan parça engellemez', async () => {
  let k = kur([R(1, 0)]); await k.bitir(); assert.deepEqual((await k.y.kesim(RECETE, AYAR)).not, []); k.belge.sekiller = [...k.belge.sekiller, R(2, 300)]; assert.match((await k.y.kesim(RECETE, AYAR)).not.join(), /adedi/);
  k = kur([R(1, 0), { id: 2, type: 'plaka', x: 300, y: 0, w: 80, h: 60, r: 5, hd: 1, off: 15 }]); k.belge.yerlesimAyarla({ ...k.y.hal, adet: { 1: 2, 2: 0 } }); await k.bitir(); assert.equal(k.y.hata, null, k.y.hata?.m); assert.equal(k.y.sac.yer.length, 2); assert.equal((await k.y.kesim(RECETE, AYAR)).engel, undefined);
});
test('tek tip parça: satır dizimi girişi ve yazının öbür harflerini hesaba katar', async () => {
  for (const [s, adet, W, H, bosluk] of [[R(1, 0, { w: 100, h: 100 }), 9, 448, 336, 5], [{ id: 1, type: 'text', x: 0, y: 0, metin: 'A1', h: 50 }, 60, 1000, 600, 5], [{ id: 1, type: 'text', x: 0, y: 0, metin: 'PLAZMA', h: 40 }, 30, 1000, 600, 20]]) {
    const B = Y.parcaBul([s]), G = await Y.girisleriBul(B.parcalar, RECETE, AYAR, u), h = [[0, 0], [W, 0], [W, H], [0, H]]; assert.equal(G.engel, undefined, G.engel);
    const r = yerles({ bosluk, pay: 10, don: 90, sure: 2500, sessiz: 600, saclar: [{ id: 's', ad: 's', halka: h }], parcalar: B.parcalar.map((p) => ({ id: p.key, adet: Math.ceil(adet / B.parcalar.length), kerf: RECETE.kerf, halkalar: p.sekiller.flatMap(kont).map((k) => k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]])), girisler: G.girisler[p.key].map((g) => g.yol) })) });
    for (const c of r.saclar) assert.equal(Y.denetle(Y.kopyalar(c, B.parcalar, G.girisler), h, { bosluk, pay: 10 }).size, 0, s.type);
  }
});
test('yuvarlak köşeli kenarın ortasına konan giriş orada kalır', async () => {
  for (const [w, h, r] of [[100, 60, 5], [120, 40, 20]]) { const s0 = R(1, 0, { w, h, r }), K = kont(s0)[0].pts; for (let i = 0; i < K.length; i++) { const a = K[i], b = K[(i + 1) % K.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 15) continue; const g = [i + 0.5, K.length], P = girisNokta(K, g), s = await hazirla([ozYaz(s0, 0, { giris: g }, RECETE.id)], RECETE, AYAR, u); assert.equal(s.engel, undefined, s.engel); const t = s.kesimler[0].temas; assert.ok(Math.hypot(t[0] - P[0], t[1] - P[1]) < 2, `${w}x${h} r${r}: ${t} ≠ ${P}`); } }
});
