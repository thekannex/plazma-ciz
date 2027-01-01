// Yerleşim: çizimdeki parçalar, saca konmuş kopyalar, bağımsız denetim, kesim sırası, kalan sac. Ekrandan ve yerleştirme motorundan bağımsız.
// Parçanın kendi koordinatı: sol alt köşesi (0,0). Sacdaki yeri: önce deg kadar çevir, sonra (dx, dy) kaydır.
import { coz, yakinCiftler } from './geo/analiz.js';
import { kutu, icinde, tasi, alan, uzak } from './geo/sekil.js';
import { cevir } from './geo/duzenle.js';
import { kont, topKutu } from './belge.js';
import { girisYeri, ozel } from './sekilayar.js';
import { hazirla } from './hazirlik.js';

export const YER_AYAR = { bosluk: 5, pay: 10, don: 90, bekle: 0, sira: 'yakin', bas: 'oto', dizi: 'y' };
export const BASLAR = ['oto', 'fl', 'fr', 'bl', 'br'], DIZILER = ['y', 'x'];
// Dizmenin başladığı köşe: seçilmediyse sıfır köşesi
export const basKose = (ayar, kose) => (ayar.bas && ayar.bas !== 'oto' ? ayar.bas : kose ?? 'fl');
export const DON = [[0, 'Yok'], [90, '90° ve düz oturan açı'], [15, 'Serbest']], BEKLE = [0, 5, 10, 20, 30], SIRA = [['yakin', 'En yakın parça'], ['atla', 'Atlayarak (sac az ısınır)']];
const KOPYA = 1000000, y3 = (v) => Math.round(v * 1000) / 1000;

// ---- çizimdeki parçalar ----
const AD = { flans: (s) => 'Flanş ' + (s.oran ? y3(s.D) + ' × ' + y3(s.D * s.oran) : 'Ø' + y3(s.D)), circle: (s) => (s.oran ? 'Oval ' + y3(s.d) + ' × ' + y3(s.d * s.oran) : 'Daire Ø' + y3(s.d)), text: (s) => 'Yazı ' + s.metin.slice(0, 14), plaka: () => 'Plaka', rect: () => 'Dikdörtgen', berkitme: () => 'Berkitme', kosebent: () => 'Köşebent', slot: () => 'Kanal' };
const parcaBellek = new WeakMap();
// Bir dış kenarın içindeki her şey onunla gider; bir şeklin (yazı gibi) bütün parçaları birlikte kalır. Aynı olanlar tek satırdır, adedi çizimdeki sayısıdır.
// → { parcalar: [{ key, ad, sekiller, b, w, h, adet, kaynak: [[şekil no], …] }], imza } ya da { engel, konturlar }
export function parcaBul(sekiller) {
  let r = parcaBellek.get(sekiller); if (!r) parcaBellek.set(sekiller, (r = bul(sekiller))); return r;
}
function bul(sekiller) {
  const c = coz(sekiller), engel = (m, l) => ({ engel: m, konturlar: l.map((o) => o.kontur), parcalar: [], imza: '' });
  if (c.acik.length) return engel(c.acik.length + ' açık çizgi var, kapanmadan yerleştirilemez.', c.acik);
  if (c.cakisan.length) return engel('Üst üste binen ya da birbirine değen çizgiler var. Ayır ya da kırp.', c.cakisan);
  const ust = new Map(sekiller.map((s) => [s.id, s.id])), kok = (i) => { while (ust.get(i) !== i) i = ust.get(i); return i; };
  for (const o of [...c.delikler, ...c.dislar]) if (o.ust) { const a = kok(o.sekilId), b = kok(o.ust.sekilId); if (a !== b) ust.set(Math.max(a, b), Math.min(a, b)); }
  const kume = new Map(); for (const s of [...sekiller].sort((p, q) => p.id - q.id)) { const k = kok(s.id); if (!kume.has(k)) kume.set(k, []); kume.get(k).push(s); }
  const m = new Map(), imzalar = [];
  for (const [key, l] of kume) {
    const b = topKutu(l), geo = l.map((s) => kont(s).map((k) => k.pts.map((p) => Math.round((p[0] - b[0]) * 100) + ',' + Math.round((p[1] - b[1]) * 100)).join(' ')).join('/')).join('|'), im = geo + JSON.stringify(l.map((s) => s.oz ?? 0)), v = m.get(im);
    if (v) { v.adet++; v.kaynak.push(l.map((s) => s.id)); continue; }
    m.set(im, { key, ad: l.length === 1 && AD[l[0].type] ? AD[l[0].type](l[0]) : 'Parça', sekiller: l, b, w: b[2] - b[0], h: b[3] - b[1], adet: 1, kaynak: [l.map((s) => s.id)], geo });
  }
  const parcalar = [...m.values()]; let n = 0; for (const p of parcalar) { n++; if (p.ad === 'Parça') p.ad += ' ' + n; imzalar.push(p.key + ':' + ozet(p.geo)); }
  return { parcalar, imza: imzalar.join(';') };
}
function ozet(s) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i); a = Math.imul(a ^ k, 0x01000193) >>> 0; b = (Math.imul(b, 33) + k) >>> 0; } return s.length + '-' + a.toString(36) + b.toString(36); }
const yerel = (s, b) => tasi(s, -b[0], -b[1]);

// ---- girişler ----
// Her kesimin giriş yeri parça tek başınayken bir kez bulunur, sonra bütün kopyalarda aynıdır: parça girişiyle birlikte yer kaplar.
// → { girisler: { key: [{ i: şekil sırası, no: kontur, giris: [yer, n], yol: [[x,y]…], kerf }] } } ya da { engel, konturlar }
export async function girisleriBul(parcalar, recete, ayar, uret) {
  const ara = 200 + 4 * (recete.leadin || 0), dizi = [], yer = new Map(); let x = 0, id = 1;
  for (const p of parcalar) { p.sekiller.forEach((s, i) => { yer.set(id, { p, i, x }); dizi.push({ ...tasi(yerel(s, p.b), x, 0), id: id++ }); }); x += p.w + ara; }
  const geri = (l) => l.map((k) => { const q = [...yer.values()].reduce((e, v) => (v.x <= k.pts[0][0] + ara / 2 && v.x >= e.x ? v : e), { x: -Infinity, p: parcalar[0] }); return { ...k, pts: k.pts.map((n) => [n[0] - q.x + q.p.b[0], n[1] + q.p.b[1]]) }; });
  let s = await hazirla(dizi, recete, ayar, uret); if (s.engel) return { engel: s.engel, konturlar: geri(s.konturlar) };
  const sabit = girisleriSabitle(dizi, s.kesimler.map((k) => ({ id: k.sekilId, no: k.konturNo, giris: k.secili ? null : girisYeri(kont(dizi.find((q) => q.id === k.sekilId))[k.konturNo].pts, k.temas).giris })));
  s = await hazirla(sabit, recete, ayar, uret); if (s.engel) return { engel: s.engel, konturlar: geri(s.konturlar) };
  const g = {}; for (const p of parcalar) g[p.key] = [];
  for (const k of s.kesimler) { const v = yer.get(k.sekilId), q = sabit.find((z) => z.id === k.sekilId); g[v.p.key].push({ i: v.i, no: k.konturNo, giris: q.oz[k.konturNo].giris, yol: k.yol.slice(0, Math.max(1, k.giris)).map((n) => [y3(n[0] - v.x), y3(n[1])]), kerf: sekilKerf(q, k.konturNo, recete) }); }
  return { girisler: g };
}
const sekilKerf = (s, no, r) => ozel(s, no, r.id).d.kerf ?? r.kerf;
// Seçilmemiş girişlere yer yazar; `oto` olduğu için kullanıcı seçimi sayılmaz
function girisleriSabitle(sekiller, l) {
  const m = new Map(); for (const g of l) if (g.giris) { if (!m.has(g.id)) m.set(g.id, []); m.get(g.id).push(g); }
  return sekiller.map((s) => { const q = m.get(s.id); if (!q) return s; const oz = { ...s.oz }; for (const { no, giris } of q) if (!oz[no]?.giris) oz[no] = { ...oz[no], giris, oto: true }; return { ...s, oz }; });
}

// ---- saca konmuş kopyalar ----
const koy = (s, { deg, dx, dy }) => tasi(deg ? cevir(s, deg, [0, 0]) : s, dx, dy);
export const cevirNokta = ([x, y], { deg, dx, dy }) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s + dx, x * s + y * c + dy]; };
const kopyaBellek = new WeakMap();
// Bir kopyanın çizgileri ve girişleri: { ks: Kontur[], gs: yol[], b: kutu, b0: girişsiz kutu, yer }
export function kopya(yer, parca, girisler) {
  let k = kopyaBellek.get(yer); if (k && k.parca === parca && k.girisler === girisler) return k;
  const ks = parca.sekiller.flatMap((s) => kont(s)).map((c) => ({ closed: true, pts: c.pts.map(([x, y]) => cevirNokta([x - parca.b[0], y - parca.b[1]], yer)) })), gs = (girisler ?? []).map((g) => g.yol.map((p) => cevirNokta(p, yer)));
  k = { yer, parca, girisler, ks, gs, b0: kutu(ks), b: kutu([...ks, ...gs.map((pts) => ({ pts }))]) }; kopyaBellek.set(yer, k); return k;
}
export const kopyalar = (sac, parcalar, girisler) => { const m = new Map(parcalar.map((p) => [p.key, p])); return sac.yer.map((y) => kopya(y, m.get(y.p), girisler[y.p])); };
export const icindeMi = icinde, malzemede = (p, ks) => ks.reduce((n, k) => n + (icinde(p, k.pts) ? 1 : 0), 0) % 2 === 1;
export const dikMi = (h) => h.length === 4 && h.every((p, i) => { const q = h[(i + 1) % 4]; return Math.abs(p[0] - q[0]) < 1e-6 !== Math.abs(p[1] - q[1]) < 1e-6; });
const degiyor = (a, b, d) => a[0] - d <= b[2] && b[0] - d <= a[2] && a[1] - d <= b[3] && b[1] - d <= a[3];

// Yerleştirme motorundan bağımsız denetim: parçalar üst üste binmez, araları en az `bosluk`; parça ve girişi sacın içinde, kenardan en az `pay`;
// hiçbir giriş bir parçanın malzemesinde değil. yalniz: yalnız bu kopyayı ilgilendirenler. → Map(sıra → neden)
// dolu: sacın daha önce kesilmiş yerleri; onlara da `bosluk` kadar uzak durulur
export function denetle(l, halka, { bosluk, pay }, yalniz = null, dolu = null) {
  const kotu = new Map(), de = (i, m) => { if (!kotu.has(i)) kotu.set(i, m); }, d = bosluk - 1e-3, e = pay - 1e-3, dik = dikMi(halka), S = kutu([{ pts: halka }]);
  const bakilan = l.map((_, i) => i).filter((i) => yalniz === null || i === yalniz || degiyor(l[i].b, l[yalniz].b, d));
  const ks = [], sahip = []; for (const i of bakilan) for (const k of [...l[i].ks, ...l[i].gs.map((pts) => ({ pts: pts.length > 1 ? pts : [pts[0], pts[0]], closed: false }))]) { ks.push(k); sahip.push(i); }
  for (const c of yakinCiftler(ks, d)) { const [a, b] = c.split(',').map((q) => sahip[q]); if (a !== b) { de(a, 'Başka parçaya değiyor'); de(b, 'Başka parçaya değiyor'); } }
  for (const i of bakilan) for (const j of bakilan) { if (i === j || !degiyor(l[i].b, l[j].b, 0)) continue; if ([...l[i].ks.map((k) => k.pts[0]), ...l[i].gs.map((g) => g[0])].some((p) => malzemede(p, l[j].ks))) { de(i, 'Başka parçanın üstünde'); de(j, 'Başka parçayla üst üste'); } }
  if (dolu?.length) {
    const D = dolu.map((pts) => ({ pts, closed: true, b: kutu([{ pts }]) }));
    for (const i of bakilan) {
      const y = D.filter((q) => degiyor(l[i].b, q.b, d)); if (!y.length) continue; const q = [...y, ...l[i].ks, ...l[i].gs.map((pts) => ({ pts: pts.length > 1 ? pts : [pts[0], pts[0]], closed: false }))], n = y.length;
      if ([...l[i].ks.map((k) => k.pts[0]), ...l[i].gs.map((g) => g[0])].some((p) => y.some((k) => icinde(p, k.pts))) || y.some((k) => malzemede(k.pts[0], l[i].ks)) || [...yakinCiftler(q, d)].some((c) => { const [a, b] = c.split(',').map(Number); return (a < n) !== (b < n); })) de(i, 'Kesilmiş yere geliyor');
    }
  }
  for (const i of bakilan) {
    if (l[i].gs.some((g) => malzemede(g[0], l[i].ks))) de(i, 'Girişi kendi üstünde');
    const b = l[i].b; if (dik) { if (b[0] < S[0] + e || b[1] < S[1] + e || b[2] > S[2] - e || b[3] > S[3] - e) de(i, 'Sacdan taşıyor'); continue; }
    if ([...l[i].ks, ...l[i].gs.map((pts) => ({ pts }))].some((k) => !icinde(k.pts[0], halka))) { de(i, 'Sacdan taşıyor'); continue; }
    const q = [{ pts: halka, closed: true }, ...l[i].ks, ...l[i].gs.map((pts) => ({ pts: pts.length > 1 ? pts : [pts[0], pts[0]], closed: false }))]; for (const c of yakinCiftler(q, e)) if (c.startsWith('0,')) { de(i, 'Sacdan taşıyor'); break; }
  }
  return kotu;
}
// İstenen adet ile konan + sığmayan aynı mı. → fazla ya da eksik olan parçalar
// doldur: sacı dolduran parçalar; onların sayısı serbesttir
export function adetDenetle(sonuc, adet, doldur = []) {
  const n = {}; for (const y of [...sonuc.saclar.flatMap((s) => s.yer), ...sonuc.sigmayan]) n[y.p] = (n[y.p] ?? 0) + 1;
  return [...new Set([...Object.keys(n), ...Object.keys(adet)])].filter((k) => !doldur.includes(Number(k)) && (n[k] ?? 0) !== (adet[k] ?? 0));
}

// ---- sıra ----
// Deliğin içindeki parça, dışındakinden önce kesilir: delik düşünce o da düşer
function oncekiler(l) { return l.map((a, j) => l.flatMap((b, i) => (i !== j && b.b0[0] > a.b0[0] && b.b0[1] > a.b0[1] && b.b0[2] < a.b0[2] && b.b0[3] < a.b0[3] && a.ks.some((k) => icinde(b.ks[0].pts[0], k.pts)) ? [i] : []))); }
export function siraDuzelt(l, istenen) {
  const once = oncekiler(l), o = [], v = new Set(), ek = (i) => { if (v.has(i)) return; v.add(i); once[i].sort((a, b) => istenen.indexOf(a) - istenen.indexOf(b)).forEach(ek); o.push(i); };
  istenen.forEach(ek); return o;
}
// Sıfır köşesinden başlayıp en yakın parçaya gider. atla: önce birer atlayarak, sonra kalanlar (yan yana iki parça art arda kesilmez)
export function otoSira(l, bas, tur = 'yakin') {
  const m = l.map((k) => [(k.b0[0] + k.b0[2]) / 2, (k.b0[1] + k.b0[3]) / 2]), kalan = new Set(m.keys()), s = []; let p = bas;
  while (kalan.size) { let e = -1, d = Infinity; for (const i of kalan) { const u = uzak(m[i], p); if (u < d - 1e-6) { d = u; e = i; } } kalan.delete(e); s.push(e); p = m[e]; }
  return siraDuzelt(l, tur === 'atla' ? [...s.filter((_, i) => i % 2 === 0), ...s.filter((_, i) => i % 2)] : s);
}

// ---- kesime ----
export const sifirYeri = (sac, kose) => (sac.nokta ? [0, 0] : koseYeri(sac, kose));
export function koseYeri(sac, kose) { const b = kutu([{ pts: sac.halka }]); return [kose?.[1] === 'r' ? b[2] : b[0], kose?.[0] === 'b' ? b[3] : b[1]]; }
// Sacdaki kopyalar, çizim şekli olarak. `kaynak`: çizimde hangi şekillerden geldi (şekle özel ayar onlara yazılır), `blok`: kaçıncı parça
export function sacSekilleri(sac, parcalar, girisler) {
  const m = new Map(parcalar.map((p) => [p.key, p])); let id = KOPYA;
  return sac.yer.flatMap((y, blok) => { const p = m.get(y.p), g = girisler[y.p]; return girisleriSabitle(p.sekiller.map((s, i) => ({ ...koy(yerel(s, p.b), y), id: id + i, blok, kaynak: p.kaynak.map((k) => k[i]) })), g.map((k) => ({ id: id + k.i, no: k.no, giris: k.giris })), (id += p.sekiller.length)); });
}

// ---- kalan sac ----
export const EN_KUCUK_ARTIK = 100;
// Çokgenin e ekseninde v'nin yon tarafında kalan yanı. Girintili çokgen ikiye ayrılırsa kabul edilmez
function kirp(h, e, v, yon) { const o = []; h.forEach((a, i) => { const b = h[(i + 1) % h.length], x = (a[e] - v) * yon >= 0, y = (b[e] - v) * yon >= 0; if (x) o.push(a); if (x !== y) { const t = (v - a[e]) / (b[e] - a[e]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return o.filter((p, i) => uzak(p, o[(i + 1) % o.length]) > 1e-6); }
// Kesilen işin yanında kalan en büyük parça; işe yaramayacak kadar küçükse null. b: işin kapladığı kutu
export function kalanSac(halka, b) {
  let en = null, ea = 0; for (const [e, v, yon] of [[0, b[2], 1], [0, b[0], -1], [1, b[3], 1], [1, b[1], -1]]) { const k = kirp(halka, e, v, yon); if (k.length < 3) continue; const q = kutu([{ pts: k }]); if (Math.min(q[2] - q[0], q[3] - q[1]) < EN_KUCUK_ARTIK) continue; const c = coz([{ id: 1, type: 'path', pts: k, closed: true }]); if (c.acik.length || c.cakisan.length) continue; const a = alan(k); if (a > ea) { ea = a; en = k; } } return en;
}
// Rafa girecek biçim: dikdörtgense köşesi (0,0); değilse sıfıra en yakın köşesi (0,0) ve ilk nokta olur, kesimde torç o köşeye götürülür
export function rafBicimi(h, kose = 'fl') {
  const b = kutu([{ pts: h }]); if (dikMi(h)) { const w = y3(b[2] - b[0]), y = y3(b[3] - b[1]); return { halka: [[0, 0], [w, 0], [w, y], [0, y]], nokta: false }; }
  const z = [kose?.[1] === 'r' ? b[2] : b[0], kose?.[0] === 'b' ? b[3] : b[1]], n = h.reduce((e, p, i) => (uzak(p, z) < uzak(h[e], z) - 1e-9 ? i : e), 0), p0 = h[n]; return { halka: [...h.slice(n), ...h.slice(0, n)].map((p) => [y3(p[0] - p0[0]), y3(p[1] - p0[1])]), nokta: true };
}

// ---- yarım kalan sac ----
// Çizgiyi en çok t kadar saptırarak seyreltir (kayıt ve raf şişmesin)
function seyrelt(pts, t = 0.05) {
  const al = new Set([0, pts.length - 1]), is = [[0, pts.length - 1]];
  while (is.length) { const [a, b] = is.pop(), A = pts[a], B = pts[b], x = B[0] - A[0], y = B[1] - A[1], u = x * x + y * y; let e = -1, m = t; for (let i = a + 1; i < b; i++) { const p = pts[i], k = u ? Math.max(0, Math.min(1, ((p[0] - A[0]) * x + (p[1] - A[1]) * y) / u)) : 0, q = Math.hypot(p[0] - A[0] - k * x, p[1] - A[1] - k * y); if (q > m) { m = q; e = i; } } if (e > 0) { al.add(e); is.push([a, e], [e, b]); } }
  const l = [...al].sort((a, b) => a - b).map((i) => [y3(pts[i][0]), y3(pts[i][1])]); return l.length > 2 ? l : pts;
}
// Kesimle birlikte saklanır: hangi kesim hangi parçanın hangi çizgisi. Parça şekli bir kez yazılır, kopyalar yalnız yeriyle
// → { yer, cizgi: { key: [[x,y]…][] }, giris: { key: yol[] }, sira: [[kaçıncı parça, kaçıncı çizgi], …], kerf }
export function kesimKaydi(yer, parcalar, girisler, sekiller, kesimler, kerf) {
  const cizgi = {}, giris = {}, bas = {}, m = new Map();
  for (const p of parcalar) { let n = 0; bas[p.key] = p.sekiller.map((s) => { const o = n; n += kont(s).length; return o; }); cizgi[p.key] = p.sekiller.flatMap((s) => kont(s)).map((k) => seyrelt(k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]]))); giris[p.key] = cizgi[p.key].map(() => null); for (const g of girisler[p.key]) giris[p.key][bas[p.key][g.i] + g.no] = g.yol; }
  const ilk = new Map(); for (const s of sekiller) { if (!ilk.has(s.blok)) ilk.set(s.blok, s.id); m.set(s.id, [s.blok, s.id - ilk.get(s.blok)]); }
  return { yer, cizgi, giris, kerf, sira: kesimler.map((k) => { const [blok, i] = m.get(k.sekilId); return [blok, bas[yer[blok].p][i] + k.konturNo]; }) };
}
// Noktaları saran dışbükey çokgen, r kadar genişletilmiş
function saran(yol, r) {
  const p = yol.flatMap(([x, y]) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4, q = r / Math.cos(Math.PI / 8); return [y3(x + q * Math.cos(a)), y3(y + q * Math.sin(a))]; })).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const yari = (l) => { const o = []; for (const c of l) { while (o.length > 1) { const a = o.at(-2), b = o.at(-1); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9) break; o.pop(); } o.push(c); } o.pop(); return o; }; return [...yari(p), ...yari([...p].reverse())];
}
// Kesim n. çizgide kaldıysa (ilk n çizgi kesilmiş; `yarim`: n. çizgiye de başlanmış) sacın dolu yerleri ve hâlâ gereken parçalar.
// Kesilen çizginin içi bütünüyle dolu sayılır; yarım kesilen de öyle. → { dolu: [[x,y]…][], kalan: { key: adet }, biten, yarimParca }
export function yarimSac(kayit, n, yarim, eskiDolu = []) {
  const { yer, cizgi, giris, sira, kerf } = kayit, kes = sira.slice(0, n + (yarim ? 1 : 0)), halka = [], iz = [];
  for (const [blok, j] of kes) { const y = yer[blok], g = giris[y.p][j]; halka.push(cizgi[y.p][j].map((p) => cevirNokta(p, y).map(y3))); if (g && !g.every((p) => icinde(p, cizgi[y.p][j]))) iz.push(saran(g.map((p) => cevirNokta(p, y)), kerf / 2)); }
  const hepsi = [...eskiDolu, ...halka], dis = hepsi.filter((h, i) => !hepsi.some((q, k) => k !== i && icinde(h[0], q))), dolu = [...dis, ...iz.filter((h) => !dis.some((q) => h.every((p) => icinde(p, q))))];
  const son = yer.map(() => -1); sira.forEach(([blok], i) => { son[blok] = i; }); const kalan = {}, bas = new Set(kes.map(([blok]) => blok)); let biten = 0, yarimParca = 0;
  yer.forEach((y, i) => { if (son[i] < n) biten++; else { kalan[y.p] = (kalan[y.p] ?? 0) + 1; if (bas.has(i)) yarimParca++; } }); return { dolu, kalan, biten, yarimParca };
}
export const doluMu = (l) => Array.isArray(l) && l.length <= 5000 && l.every((h) => Array.isArray(h) && h.length >= 3 && h.length <= 20000 && h.every(noktaMi));

// ---- dosya ----
const sayi = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, noktaMi = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => sayi(v, -1e5, 1e5));
export const halkaMi = (h) => Array.isArray(h) && h.length >= 3 && h.length <= 500 && h.every(noktaMi) && alan(h) > 1;
export function yerlesimOku(v) {
  const kotu = () => { throw new Error('Çizim dosyası bozuk (yerleşim)'); }; if (v === undefined || v === null) return null; if (typeof v !== 'object' || Array.isArray(v)) kotu();
  const a = { ...YER_AYAR, ...v.ayar }; if (!sayi(a.bosluk, 0, 200) || !sayi(a.pay, 0, 500) || !DON.some(([d]) => d === a.don) || !BEKLE.includes(a.bekle) || !SIRA.some(([s]) => s === a.sira) || !BASLAR.includes(a.bas) || !DIZILER.includes(a.dizi)) kotu();
  const o = { ayar: a, doldur: v.doldur ?? [], adet: {}, sac: v.sac ?? { w: 1500, h: 1000 }, artik: v.artik ?? [], yeniSac: v.yeniSac !== false, no: v.no ?? 0, sonuc: null };
  if (!sayi(o.sac.w, 20, 20000) || !sayi(o.sac.h, 20, 20000) || !Array.isArray(o.doldur) || !o.doldur.every(Number.isInteger) || !Array.isArray(o.artik) || !o.artik.every((i) => typeof i === 'string')) kotu();
  for (const [k, n] of Object.entries(v.adet ?? {})) { if (!/^\d+$/.test(k) || !Number.isInteger(n) || n < 0 || n > 999) kotu(); o.adet[k] = n; }
  const s = v.sonuc; if (!s) return o; const yerMi = (y) => y && typeof y.p === 'number' && [y.deg, y.dx, y.dy].every((q) => sayi(q, -1e5, 1e5));
  if (!s.oz || !sayi(s.oz.bosluk, 0, 200) || !sayi(s.oz.pay, 0, 500)) kotu();
  if (typeof s.imza !== 'string' || !Array.isArray(s.saclar) || !s.saclar.length || !Array.isArray(s.sigmayan) || !s.girisler || typeof s.girisler !== 'object') kotu();
  for (const q of s.saclar) if (!halkaMi(q.halka) || (q.dolu && !doluMu(q.dolu)) || !Array.isArray(q.yer) || !q.yer.every((y) => yerMi(y) && Array.isArray(s.girisler[y.p]))) kotu();
  for (const g of Object.values(s.girisler).flat()) if (!g || !Number.isInteger(g.i) || !Number.isInteger(g.no) || !noktaMi(g.giris) || !Array.isArray(g.yol) || !g.yol.length || !g.yol.every(noktaMi)) kotu();
  if (!Number.isInteger(o.no) || !s.saclar[o.no]) o.no = 0; o.sonuc = s; return o;
}
