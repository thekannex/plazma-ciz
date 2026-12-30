// Yerleşim (nesting) ve artık rafı. Motorun sonucu, motordan bağımsız denetimle ve FreeCAD ile karşılaştırılır.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as Y from '../src/yerlesim.js'; import { Raf, artikOku, olculen, halkaHatasi } from '../src/artik.js';
import { hazirla } from '../src/hazirlik.js'; import { uret } from '../motor/uret.js'; import { yerles, kapladigi } from '../motor/yerles.js'; import { yerlesIscide } from '../motor/yerlesim-isci.js';
import { kont, belgeOku } from '../src/belge.js'; import { icinde, kutu, alan } from '../src/geo/sekil.js'; import { ozYaz, girisNokta } from '../src/sekilayar.js'; import { coz } from '../src/geo/analiz.js';
import { interpret } from '../src/tablet/interp.js'; import { karsilastir, FC_VAR } from './fc.js'; import { RECETE, AYAR } from './ornekler.js';
const u = async (i) => uret(i), dik = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]], FL = { id: 1, type: 'flans', x: 300, y: 50, D: 200, d: 120, n: 4, hd: 18, pcd: 160 }, KUCUK = { id: 2, type: 'rect', x: 0, y: 0, w: 60, h: 40, r: 5 }, KOSE = { id: 3, type: 'kosebent', x: 600, y: 0, w: 150, h: 150, t: 50 };
const is = (B, G, adet, sac, ek = {}) => ({ bosluk: 5, pay: 10, don: 90, sure: 4000, sessiz: 700, saclar: sac, parcalar: B.parcalar.filter((p) => adet[p.key]).map((p) => ({ id: p.key, adet: adet[p.key], kerf: RECETE.kerf, halkalar: p.sekiller.flatMap(kont).map((k) => k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]])), girisler: G.girisler[p.key].map((g) => g.yol) })), ...ek });
async function kur(S, adet, halka, ek = {}, recete = RECETE, ayar = AYAR) {
  const B = Y.parcaBul(S), G = await Y.girisleriBul(B.parcalar, recete, ayar, u); assert.equal(G.engel, undefined, G.engel); const q = is(B, G, adet, ek.saclar ?? [{ id: 's', ad: 's', halka }], ek), r = yerles(q);
  return { B, G, q, r, l: Y.kopyalar(r.saclar[0], B.parcalar, G.girisler) };
}

test('parçalar: delik ve içindeki şekil parçayla birlikte, aynılar tek satır, açık çizgi engel', () => {
  const S = [FL, { ...FL, id: 9, x: 900 }, { id: 4, type: 'rect', x: 1200, y: 0, w: 100, h: 100, r: 0 }, { id: 5, type: 'circle', x: 1250, y: 50, d: 30 }], B = Y.parcaBul(S);
  assert.deepEqual(B.parcalar.map((p) => [p.key, p.adet, p.sekiller.length]), [[1, 2, 1], [4, 1, 2]]); assert.deepEqual(B.parcalar[0].kaynak, [[1], [9]]);
  assert.match(Y.parcaBul([{ id: 1, type: 'path', pts: [[0, 0], [10, 0]], closed: false }]).engel, /açık/); assert.notEqual(B.imza, Y.parcaBul(S.slice(1)).imza);
});
for (const [don, kose] of [[0, 'fl'], [90, 'fr'], [15, 'bl'], [15, 'br']]) test(`yerleştirme: döndürme ${don}, sıfır ${kose}: çakışma, taşma, adet, giriş; G-code sacın içinde`, async () => {
  const adet = { 1: 4, 2: 12, 3: 5 }, H = dik(1200, 700), ayar = { ...AYAR, kose }, { B, G, q, r, l } = await kur([FL, KUCUK, KOSE], adet, H, { don, ters: kose[1] === 'r' }, RECETE, ayar);
  assert.deepEqual(Y.adetDenetle(r, adet), []); assert.equal(r.sigmayan.length, 0); assert.equal(Y.denetle(l, H, q).size, 0); if (!don) assert.ok(r.saclar[0].yer.every((y) => y.deg === 0));
  const K = kutu(l.flatMap((k) => k.ks)); assert.ok(kose[1] === 'r' ? 1200 - K[2] < 30 : K[0] < 30, 'iş sıfır köşesinin yanında toplanır: ' + K);
  const o = Y.otoSira(l, Y.sifirYeri({ halka: H }, kose)), sac = { halka: H, yer: o.map((i) => r.saclar[0].yer[i]) }, s = await hazirla(Y.sacSekilleri(sac, B.parcalar, G.girisler), RECETE, ayar, u, { halka: H, sifir: Y.sifirYeri(sac, kose), bekle: 10 }); assert.equal(s.engel, undefined, s.engel);
  assert.equal(s.parca, 21); assert.equal(s.kesimler.length, 4 * 6 + 12 + 5); assert.deepEqual(s.uyarilar, []); assert.equal(s.tasinan, 0, 'girişler yerleştirmede hesaplananla aynı');
  const P = interpret(s.gcode), [zx, zy] = Y.sifirYeri(sac, kose), M = [P.bounds.min[0], P.bounds.max[0]]; assert.ok(M[0] >= -zx - 1e-6 && M[1] <= 1200 - zx + 1e-6, M.join());
  // her delme noktası hurdada: hiçbir parçanın malzemesinde değil. Girişler (delme) hesaplanan yerde
  const ks = l.flatMap((k) => k.ks); for (const k of s.kesimler) { assert.equal(ks.filter((c) => icinde(k.p, c.pts)).length % 2, 0, String(k.p)); assert.ok(icinde(k.p, H)); }
  // parça bitmeden ötekine geçilmez, aralarda bekleme var ve torç kapalı
  const blok = s.kesimler.map((k) => Y.sacSekilleri(sac, B.parcalar, G.girisler).find((q) => q.id === k.sekilId).blok); assert.deepEqual(blok, [...blok].sort((a, b) => a - b));
  const L = s.gcode.split('\n'); let acik = false, bek = 0; for (const q of L) { if (/^M3 S[1-9]/.test(q)) acik = true; if (/^M3 S0/.test(q)) acik = false; if (/^G4 P10;/.test(q)) { bek++; assert.equal(acik, false); } } assert.equal(bek, 20); assert.ok(zy === 0 || kose[0] === 'b');
});
test('küçük parça büyük parçanın deliğine girer, ondan önce kesilir; iki giriş de hurdada', async () => {
  const S = [{ id: 1, type: 'flans', x: 200, y: 200, D: 300, d: 220, n: 0, hd: 0, pcd: 260 }, { id: 2, type: 'circle', x: 500, y: 0, d: 90 }], H = dik(330, 330), { B, G, q, r, l } = await kur(S, { 1: 1, 2: 1 }, H); assert.equal(r.sigmayan.length, 0); assert.equal(Y.denetle(l, H, q).size, 0);
  const o = Y.otoSira(l, [0, 0]), sac = { halka: H, yer: o.map((i) => r.saclar[0].yer[i]) }; assert.equal(sac.yer[0].p, 2); assert.deepEqual(Y.siraDuzelt(Y.kopyalar(sac, B.parcalar, G.girisler), [1, 0]), [0, 1]); const s = await hazirla(Y.sacSekilleri(sac, B.parcalar, G.girisler), RECETE, AYAR, u, { halka: H, sifir: [0, 0] }); assert.equal(s.engel, undefined, s.engel); assert.equal(s.kesimler.length, 3); assert.ok(s.kesimler[2].delik === false);
});
test('sığmayan ayrı söylenir, ikinci sac açılır, artık yeni sacdan önce kullanılır', async () => {
  const H = dik(300, 200), A = olculen([[0, 0], [260, 20], [240, 200], [10, 180]]), S = [KUCUK]; let k = await kur(S, { 2: 40 }, H); assert.ok(k.r.saclar.length >= 2); assert.deepEqual(Y.adetDenetle(k.r, { 2: 40 }), []); for (const s of k.r.saclar) assert.equal(Y.denetle(Y.kopyalar(s, k.B.parcalar, k.G.girisler), H, k.q).size, 0);
  k = await kur(S, { 2: 14 }, H, { saclar: [{ id: 'a1', ad: 'a', halka: A.halka, artik: true }, { id: 'y', ad: 'y', halka: H }] }); assert.equal(k.r.saclar[0].id, 'a1'); assert.equal(k.r.sigmayan.length, 0); assert.equal(Y.denetle(k.l, A.halka, k.q).size, 0);
  k = await kur(S, { 2: 40 }, null, { saclar: [{ id: 'a1', ad: 'a', halka: A.halka, artik: true }] }); assert.equal(k.r.saclar.length, 1); assert.ok(k.r.sigmayan.length > 0); assert.deepEqual(Y.adetDenetle(k.r, { 2: 40 }), []);
  const o = Y.otoSira(k.l, [0, 0], 'atla'), sac = { ...A, yer: o.map((i) => k.r.saclar[0].yer[i]) }, s = await hazirla(Y.sacSekilleri(sac, k.B.parcalar, k.G.girisler), RECETE, { ...AYAR, kose: 'br' }, u, { halka: A.halka, sifir: [0, 0], nokta: true }); assert.equal(s.engel, undefined, s.engel); assert.deepEqual(s.kayma, [0, 0]);
});
test('denetim çakışmayı, yakınlığı, taşmayı, girişin parçaya girmesini ve adet farkını yakalar', async () => {
  const H = dik(600, 300), { B, G } = await kur([{ ...KUCUK, w: 100, h: 100 }], { 2: 1 }, H), k = (...y) => Y.denetle(Y.kopyalar({ yer: y.map(([dx, dy]) => ({ p: 2, deg: 0, dx, dy })) }, B.parcalar, G.girisler), H, { bosluk: 5, pay: 10 });
  assert.equal(k([50, 50], [200, 50]).size, 0); assert.equal(k([50, 50], [120, 50]).size, 2); assert.equal(k([50, 50], [153, 50]).size, 2); assert.equal(k([50, 50], [50, 50]).size, 2); assert.equal(k([5, 50]).size, 1); assert.equal(k([550, 50]).size, 1); assert.equal(k([700, 50]).size, 1);
  const g = G.girisler[2][0].yol[0], yan = g[1] < 0 ? [0, -(100 + 6)] : g[1] > 100 ? [0, 106] : g[0] < 0 ? [-106, 0] : [106, 0]; assert.equal(k([250, 150], [250 + yan[0], 150 + yan[1]]).size >= 1, true, 'giriş komşuya değiyor');
  assert.deepEqual(Y.adetDenetle({ saclar: [{ yer: [{ p: 1 }, { p: 1 }] }], sigmayan: [{ p: 2 }] }, { 1: 2, 2: 2 }), ['2']);
  const s = await hazirla(Y.sacSekilleri({ yer: [{ p: 2, deg: 0, dx: 0.2, dy: 100 }] }, B.parcalar, G.girisler), RECETE, AYAR, u, { halka: H, sifir: [0, 0] }); assert.match(s.engel, /sacın dışına/);
});
test('seçilen giriş noktası ve şekle özel ayar her kopyaya gider, parçayla döner', async () => {
  const S = [ozYaz({ ...KUCUK, w: 120, h: 60, r: 0 }, 0, { giris: [1.25, 4], d: { hiz: 1700 } }, 't')], H = dik(170, 600), { B, G, r, l, q } = await kur(S, { 2: 3 }, H); assert.deepEqual(G.girisler[2][0].giris, [1.25, 4]); assert.equal(Y.denetle(l, H, q).size, 0);
  const s = await hazirla(Y.sacSekilleri({ halka: H, yer: r.saclar[0].yer }, B.parcalar, G.girisler), RECETE, AYAR, u, { halka: H, sifir: [0, 0] }); assert.equal(s.engel, undefined, s.engel); assert.ok(s.kesimler.every((k) => k.secili)); assert.ok((s.gcode.match(/F1700/g) ?? []).length >= 3 && !/F2500/.test(s.gcode));
  for (const [i, y] of r.saclar[0].yer.entries()) { const [x, z] = Y.cevirNokta([120, 15], y), k = s.kesimler[i]; assert.ok(Math.hypot(k.temas[0] - x, k.temas[1] - z) < 2, k.temas + ' ≠ ' + [x, z]); }
});
test('kapladığı yer: giriş izi parçaya eklenir, deliğin girişi deliği daraltır', () => {
  const A = (h) => h.reduce((t, p) => t + (p.reduce((q, a, i) => { const b = p[(i + 1) % p.length]; return q + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, 0), H = [dik(100, 100), [[20, 20], [20, 80], [80, 80], [80, 20]]]; const bos = A(kapladigi({ halkalar: H, girisler: [], kerf: 2 })); assert.ok(Math.abs(bos - 6400) < 1);
  const dolu = A(kapladigi({ halkalar: H, girisler: [[[50, 50], [20, 50]], [[-10, 50], [0, 50]]], kerf: 2 })); assert.ok(dolu > bos + 75 && dolu < bos + 95, String(dolu));
});
test('iş parçacığı: ara sonuçlar gelir, durdurunca en iyisiyle biter', async () => {
  const B = Y.parcaBul([FL, KUCUK, KOSE]), G = await Y.girisleriBul(B.parcalar, RECETE, AYAR, u), y = yerlesIscide(is(B, G, { 1: 5, 2: 20, 3: 10 }, [{ id: 's', ad: 's', halka: dik(1500, 1000) }], { sure: 30000, sessiz: 30000 }), () => { n++; if (n === 1) setTimeout(() => y.dur(), 50); }); let n = 0; const t = Date.now(), r = await y.sonuc; assert.ok(n >= 1); assert.ok(Date.now() - t < 9000); assert.deepEqual(Y.adetDenetle(r, { 1: 5, 2: 20, 3: 10 }), []);
});
test('kalan sac: en büyük yan, küçükse yok; raf biçimi', () => {
  assert.deepEqual(kutu([{ pts: Y.kalanSac(dik(1000, 500), [10, 10, 300, 480]) }]), [300, 0, 1000, 500]); assert.deepEqual(kutu([{ pts: Y.kalanSac(dik(1000, 500), [700, 10, 990, 480]) }]), [0, 0, 700, 500]); assert.equal(Y.kalanSac(dik(300, 300), [5, 5, 250, 250]), null);
  assert.deepEqual(Y.rafBicimi([[300, 0], [1000, 0], [1000, 500], [300, 500]]), { halka: dik(700, 500), nokta: false }); const e = Y.rafBicimi([[100, 0], [500, 50], [400, 400], [90, 300]], 'fr'); assert.equal(e.nokta, true); assert.deepEqual(e.halka[0], [0, 0]); assert.equal(e.halka.length, 4);
});
test('raf: ekle, sil, eski listeyi al, bozuk kayıt, yazılamayınca değişmez', async () => {
  let d = null; const R = new Raf([], async (t) => { d = t; }), a = await R.ekle({ ad: ' Sol parça ', malzeme: 'siyah', kalinlik: 4, halka: dik(300, 200) }); assert.equal(a.ad, 'Sol parça'); assert.deepEqual(artikOku(JSON.parse(d)), R.liste);
  const eski = [{ id: 7, name: 'Köşe', points: [[0, 0], [300, 10], [280, 250]], origin: { x: 100, y: 50 }, created: 1700000000000 }, { id: 8, name: 'bozuk', points: [[0, 0]] }, { id: 9, name: 'papyon', points: [[0, 0], [100, 100], [100, 0], [0, 100]] }], kop = structuredClone(eski); assert.equal(await R.iceAl(eski), 1); assert.equal(await R.iceAl(eski), 0); assert.deepEqual(eski, kop); assert.equal(R.liste[0].nokta, true);
  await R.sil(a.id); assert.equal(R.liste.length, 1); assert.throws(() => artikOku([{ id: 'x', halka: [[0, 0]] }]), /bozuk/); assert.throws(() => artikOku({}), /bozuk/); R.yaz = async () => { throw new Error('disk dolu'); }; await assert.rejects(R.sil(R.liste[0].id), /disk/); assert.equal(R.liste.length, 1); assert.match(halkaHatasi([[0, 0], [100, 100], [100, 0], [0, 100]]), /kesiyor|oluşturmuyor/);
});
test('dosya: yerleşim yazılıp okunur, bozuk olan reddedilir', async () => {
  const { r, G, B } = await kur([KUCUK], { 2: 3 }, dik(400, 300)), v = { surum: 1, sekiller: [KUCUK], yerlesim: { ...Y.yerlesimOku({}), adet: { 2: 3 }, sonuc: { imza: B.imza, kimlik: 1, oz: { bosluk: 5, pay: 10 }, girisler: G.girisler, sigmayan: [], saclar: [{ ad: 's', halka: dik(400, 300), nokta: false, artik: null, yer: r.saclar[0].yer }] } } }, m = JSON.parse(JSON.stringify(v));
  assert.deepEqual(Y.yerlesimOku(belgeOku(m).yerlesim), m.yerlesim); for (const f of [(y) => { y.adet = { 2: -1 }; }, (y) => { y.sonuc.saclar[0].yer[0].dx = 'a'; }, (y) => { y.sonuc.saclar[0].yer[0].p = 77; }, (y) => { y.sonuc.girisler[2][0].yol = []; }, (y) => { y.ayar.don = 7; }, (y) => { y.sonuc.saclar[0].halka = []; }]) { const k = structuredClone(m); f(k.yerlesim); assert.throws(() => belgeOku(k), /bozuk/, String(f)); }
});
test('yerleştirilmiş, dönmüş G-code FreeCAD ile aynı', { skip: FC_VAR ? false : 'FreeCAD kurulu değil: bağımsız doğrulama YAPILMADI' }, async () => {
  const isler = await Promise.all([[90, 'fl'], [15, 'br']].map(async ([don, kose]) => { const ayar = { ...AYAR, kose }, H = dik(700, 500), { B, G, r, l } = await kur([FL, KUCUK, KOSE], { 1: 2, 2: 4, 3: 2 }, H, { don, ters: kose[1] === 'r' }, RECETE, ayar), S = Y.sacSekilleri({ halka: H, yer: Y.otoSira(l, [0, 0]).map((i) => r.saclar[0].yer[i]) }, B.parcalar, G.girisler), s = await hazirla(S, RECETE, ayar, u, { halka: H, sifir: Y.sifirYeri({ halka: H }, kose), bekle: 5 }), c = coz(S); assert.equal(s.engel, undefined, s.engel); return { ad: don + kose, kerf: RECETE.kerf, gcode: s.gcode, kayma: s.kayma, uyarilar: [], delikler: c.delikler.map((o) => o.kontur), dislar: c.dislar.map((o) => o.kontur) }; })), kayik = { ...isler[0], ad: 'kayik', kayma: [isler[0].kayma[0] + 0.3, isler[0].kayma[1]] };
  const s = (await Promise.all([...isler, kayik].map((i) => karsilastir([i])))).flat(), temiz = (q) => !q.hata && q.biz === q.fc && q.gidis <= 0.06 && q.donus <= 0.06 && !q.delme.length; assert.deepEqual(s.map(temiz), [true, true, false], JSON.stringify(s)); assert.ok(alan(dik(2, 3)) === 6 && girisNokta);
});
