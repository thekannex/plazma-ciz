// Şekle özel ayarlar, seçilen giriş noktası, girişin hurdada kalması
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { hazirla } from '../src/hazirlik.js'; import { uret } from '../motor/uret.js';
import { belgeOku, kont } from '../src/belge.js'; import { tasi, uzak, icinde, konturlar } from '../src/geo/sekil.js'; import { cevir, aynala, olcekle } from '../src/geo/duzenle.js';
import { ozel, ozYaz, girisNokta, girisYeri } from '../src/sekilayar.js'; import { RECETE, AYAR } from './ornekler.js';
const h = (s, r = {}, a = {}) => hazirla(s, { ...RECETE, ...r }, { ...AYAR, ...a }, async (i) => uret(i));
const FL = { id: 1, type: 'flans', x: 0, y: 0, D: 200, d: 80, n: 4, hd: 18, pcd: 144 }, KARE = { id: 2, type: 'rect', x: 0, y: 0, w: 100, h: 60, r: 0 };
const iyi = (s) => { assert.equal(s.engel, undefined, s.engel); return s; }, bul = (s, id, no) => s.kesimler.find((k) => k.sekilId === id && k.konturNo === no), sayi = (g, r) => (g.match(r) ?? []).length;

test('şekle özel değer yalnız o kesime girer, diğerleri toplu ayarda kalır', async () => {
  const s = iyi(await h([ozYaz(FL, 1, { d: { hiz: 1800, delmeSn: 2, delmeZ: 5, kesimZ: 2, leadin: 6 } }, 't')])), g = s.gcode;
  assert.equal(sayi(g, /G4 P2\b/g), 1); assert.equal(sayi(g, /G4 P1\b/g), 5); assert.ok(/F1800/.test(g) && /F2500/.test(g)); assert.equal(s.kesimler.length, 6); assert.deepEqual(s.kesimler.filter((k) => k.ozel).map((k) => k.konturNo), [1]);
  assert.ok(uzak(bul(s, 1, 1).yol[0], bul(s, 1, 1).temas) > 6); assert.equal(s.kesimler.at(-1).konturNo, 0, 'dış kenar en son');
});
test('küçük deliğe elle yazılan hız aynen uygulanır; yazılmazsa yüzde 60', async () => {
  const S = [{ id: 1, type: 'plaka', x: 0, y: 0, w: 80, h: 80, r: 0, off: 15, hd: 8 }];
  assert.ok(!/F900\b/.test(iyi(await h(S)).gcode)); const g = iyi(await h([ozYaz(S[0], 2, { d: { hiz: 900 } }, 't')])).gcode; assert.ok(/F900\b/.test(g)); assert.ok(/F1500\b/.test(g));
});
test('başka sac için yazılmış değer kullanılmaz, giriş noktası kalır', () => { const s = ozYaz(KARE, 0, { d: { hiz: 900 }, giris: [1.5, 4] }, 'm4'); assert.deepEqual(ozel(s, 0, 'm6'), { d: {}, giris: [1.5, 4], oto: false }); assert.deepEqual(ozel(s, 0, 'm4').d, { hiz: 900 }); assert.equal(ozYaz(s, 0, {}, 'm4').oz, undefined); });
test('şekle özel hatalı değer kesimi durdurur ve şekli gösterir', async () => { const s = await h([ozYaz(KARE, 0, { d: { kesimZ: 9 } }, 't')]); assert.match(s.engel, /Şekle özel ayar: Delme yüksekliği/); assert.equal(s.konturlar.length, 1); });
test('şekle özel kerf ve kesim yönü', async () => {
  const a = bul(iyi(await h([FL])), 1, 1), b = bul(iyi(await h([ozYaz(FL, 1, { d: { kerf: 2.4, yon: 'rev' } }, 't')])), 1, 1), en = (k) => Math.max(...k.yol.map((p) => Math.hypot(...p))), al = (k) => k.yol.slice(k.giris).reduce((t, p, i, l) => { const q = l[(i + 1) % l.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
  assert.ok(Math.abs(en(a) - en(b) - 0.5) < 0.03, en(a) + ' ' + en(b)); assert.ok(al(a) * al(b) < 0);
});
for (const girisTur of ['arc', 'straight']) test('seçilen giriş noktası: ' + girisTur + ', kenar, köşe, delik; hurda tarafında', async () => {
  for (const [S, no, giris] of [[KARE, 0, [0.3, 4]], [KARE, 0, [1.5, 4]], [KARE, 0, [2, 4]], [KARE, 0, [3.9, 4]], [FL, 0, null], [FL, 1, null]]) for (const yon of ['std', 'rev']) {
    const K = konturlar(S)[no].pts, gr = giris ?? girisYeri(K, [-50, 90]).giris, P = girisNokta(K, gr), s = iyi(await h([ozYaz(S, no, { giris: gr }, 't')], { girisTur }, { yon })), k = bul(s, S.id, no), ad = JSON.stringify([S.type, no, gr, yon]);
    assert.ok(uzak(k.temas, P) < 3, ad + ' temas ' + uzak(k.temas, P)); assert.equal(icinde(k.p, K), no > 0, ad); assert.ok(k.giris >= 2 && !k.girissiz, ad); assert.ok(uzak(k.p, k.temas) > 2, ad); assert.deepEqual(s.uyarilar, [], ad);
    if (S === FL) assert.ok(sayi(s.gcode, /^G[23] /gm) >= 6, 'yaylar korunur ' + ad);
  }
});
test('giriş noktası taşıma, çevirme, aynalama, büyütme ve kopyalamayla gider', () => {
  const s = ozYaz(KARE, 0, { giris: [1.25, 4] }, 't'), P = girisNokta(kont(s)[0].pts, s.oz[0].giris); assert.deepEqual(P, [100, 15]);
  const bak = (y, b) => { const q = girisNokta(kont(y)[0].pts, y.oz[0].giris); assert.ok(uzak(q, b) < 1e-6, q + ' ≠ ' + b); };
  bak(tasi(s, 7, 8), [107, 23]); bak(cevir(s, 90, [0, 0]), [-15, 100]); bak(aynala(s, 'x', [50, 30]), [0, 15]); bak(olcekle(s, 2, 2, [0, 0]), [200, 30]);
});
test('dosya: yazılıp okunur, bozuk olan reddedilir', () => {
  const v = (oz) => ({ surum: 1, sekiller: [{ ...KARE, oz }] }), s = ozYaz(KARE, 0, { d: { hiz: 900 }, giris: [1.5, 4] }, 't'); assert.deepEqual(belgeOku(JSON.parse(JSON.stringify({ surum: 1, sekiller: [s] }))).sekiller[0], s);
  for (const k of [[], { a: {} }, { 0: { d: { hiz: 'x' } } }, { 0: { d: { kafa: -2 } } }, { 0: { giris: [9, 4] } }, { 0: { giris: [1] } }]) assert.throws(() => belgeOku(v(k)), /bozuk/, JSON.stringify(k));
});
test('kendiliğinden giriş komşu parçaya giriyorsa hurdada başka yere taşınır', async () => {
  const p = bul(iyi(await h([KARE])), 2, 0).p, S = [KARE, { id: 3, type: 'rect', x: p[0] < 50 ? -32 : 102, y: p[1] < 30 ? p[1] - 30 : p[1] - 2, w: 30, h: 32, r: 0 }];
  assert.ok(icinde(p, konturlar(S[1])[0].pts) || p[0] > 0, 'engel girişin önünde'); if (p[0] > 0 && p[0] < 100) { S[1].x = p[0] - 15; S[1].y = p[1] < 0 ? -34 : 64; S[1].h = 30; }
  const s = iyi(await h(S)), K = S.map((q) => konturlar(q)[0].pts); assert.ok(s.tasinan > 0, 'taşınan yok ' + p); for (const k of s.kesimler) { assert.ok(!K.some((q) => icinde(k.p, q))); assert.equal(k.secili, false); assert.ok(k.giris > 1); }
  assert.ok(uzak(bul(s, 2, 0).p, p) > 3);
  // dört yanı kapalı parça: hurdada yer yok, kesime izin verilmez
  const D = [KARE, { id: 4, type: 'rect', x: -40, y: -40, w: 180, h: 37, r: 0 }, { id: 5, type: 'rect', x: -40, y: 63, w: 180, h: 37, r: 0 }, { id: 6, type: 'rect', x: -40, y: 0, w: 37, h: 60, r: 0 }, { id: 7, type: 'rect', x: 103, y: 0, w: 37, h: 60, r: 0 }];
  assert.match((await h(D, { leadin: 8 })).engel ?? '', /kenarını yiyor/);
});
test('seçilen giriş komşuya giriyorsa kendiliğinden taşınmaz, söylenir', async () => { const s = await h([ozYaz(KARE, 0, { giris: [1.5, 4] }, 't'), { ...KARE, id: 3, x: 103 }]); assert.match(s.engel, /Seçtiğin giriş noktası hurdada kalmıyor/); });
