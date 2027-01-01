// Saca yerleştirme: eski programın yerleşim motoru (nest-engine.js, değiştirilmemiş) ile. Parça, girişleriyle birlikte yer kaplar.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { HEDEF } from './kopyala.js';
import { denetle, kopya } from '../src/yerlesim.js';

// Eski dosyalar CommonJS; bu paket ES modülü olduğundan elle sarılır
const yuklu = new Map();
function yukle(yol) {
  if (yuklu.has(yol)) return yuklu.get(yol).exports;
  const m = { exports: {} }; yuklu.set(yol, m);
  vm.runInThisContext('(function(module, exports, require) {' + readFileSync(yol, 'utf8') + '\n})', { filename: yol })(m, m.exports, (d) => yukle(join(dirname(yol), d)));
  return m.exports;
}
const MOTOR = () => yukle(join(HEDEF, 'workers/plazma-nest/nest-engine.js')), CLIP = () => yukle(join(HEDEF, 'lib/clipperjs/clipper_unminified.js')), S = 1000;

// Parçanın kapladığı yer: malzeme + her girişin (delme noktası ve yolu) kerf genişliğindeki izi
export function kapladigi({ halkalar, girisler, kerf }) {
  const C = CLIP(), yol = (l) => l.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), birlestir = (l, kural) => { const c = new C.Clipper(), o = new C.Paths(); c.AddPaths(l, C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, o, kural, kural); return o; };
  const sekil = birlestir(halkalar.map(yol), C.PolyFillType.pftEvenOdd), iz = new C.Paths(), co = new C.ClipperOffset(2, 0.05 * S);
  for (const g of girisler) co.AddPath(yol(g.length > 1 ? g : [g[0], [g[0][0] + 0.01, g[0][1]]]), C.JoinType.jtRound, C.EndType.etOpenRound);
  if (girisler.length) co.Execute(iz, (kerf / 2) * S);
  return birlestir([...sekil, ...iz], C.PolyFillType.pftNonZero).map((p) => C.Clipper.CleanPolygon(p, 0.01 * S)).filter((p) => p.length > 2).map((p) => p.map((q) => [q.X / S, q.Y / S]));
}

// Dolu yerleri çıkarılmış sac. Motorun tek kenar payı var: pay farkı sacın dışından önceden alınır, motora pay olarak parça aralığı verilir
// parca: saca konmuş parçaların yolları (delikleri boş kalır)
function bosSac(halka, dolu, fark, parca = []) {
  const C = CLIP(), yol = (l) => l.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })), duz = (l) => { const p = yol(l); return C.Clipper.Orientation(p) ? p : p.reverse(); }, dis = new C.Paths(), co = new C.ClipperOffset(4, 0.05 * S), o = new C.Paths(), c = new C.Clipper(), F = C.PolyFillType.pftNonZero;
  co.AddPath(duz(halka), C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(dis, -fark * S); if (!dis.length) return [halka];
  c.AddPaths(dis, C.PolyType.ptSubject, true); if (dolu?.length) c.AddPaths(dolu.map(duz), C.PolyType.ptClip, true); if (parca.length) c.AddPaths(parca.map(yol), C.PolyType.ptClip, true); c.Execute(C.ClipType.ctDifference, o, F, F); return o.length ? [...o].map((p) => p.map((q) => [q.X / S, q.Y / S])) : parca.length ? [] : [halka];
}

// Sacı doldur: `doldur` parçaları sığdığı kadar, öbürleri adedi kadar. Her sac bir kez kullanılır.
// Doldurulan birden çoksa adetleri orandır: önce orana uyan en çok takım aranır, sonra kalan boşluklara hangisi sığarsa o konur
const EN_COK_KOPYA = 999;
function doldurYerles(is, iyi, dur) {
  const M = MOTOR(), bas = Date.now(), { pay, don, sure = 30000, sessiz = 4000 } = is, bosluk = is.bosluk + 0.05, D = new Set(is.doldur), doldur = is.parcalar.filter((p) => D.has(p.id)), eb = (a, b) => (b ? eb(b, a % b) : a), bolen = doldur.length > 1 ? doldur.reduce((t, p) => eb(p.adet, t), 0) : 0;
  const P = new Map(is.parcalar.map((p) => [p.id, { ...p, rings: kapladigi(p), oran: D.has(p.id) ? (bolen ? p.adet / bolen : 1) : 0 }])), boy = Math.max(...is.saclar.map((s) => { const b = M.bbox([s.halka]); return Math.max(b[2] - b[0], b[3] - b[1]); })), cell = boy <= 1200 ? 1 : 2, gec = () => Date.now() - bas, net = (r) => Math.abs(M.netArea(r));
  const bosAlan = (yer) => is.saclar.map((s) => ({ s, rings: bosSac(s.halka, s.dolu, pay - bosluk, (yer.get(s.id) ?? []).flatMap((q) => M.rotRings(P.get(q.p).rings, q.deg).map((h) => h.map(([x, y]) => [x + q.dx, y + q.dy])))) })).filter((q) => q.rings.length);
  const SAC = bosAlan(new Map()), alanlar = SAC.reduce((t, q) => t + net(q.rings), 0);
  // Bir deneme: n(p) kadar parçayı verilen boşluklara koyar. → { yer: Map(sac → kopyalar), eksik: [parça…] }
  const dene = (n, sac, ms = 0, bit = null) => {
    const parts = [...P.values()].filter((p) => n(p) > 0).map((p) => ({ id: p.id, rings: p.rings, qty: n(p) })); if (!parts.length || !sac.length) return { yer: new Map(), eksik: [...P.values()].flatMap((p) => Array(n(p)).fill(p.id)) }; let tam = false;
    const r = M.nest({ parts, sheets: sac.map((q) => ({ id: q.s.id, name: q.s.ad, rings: q.rings, remnant: true, qty: 1 })), opts: { gap: bosluk, margin: bosluk, cell, rotStep: don, fillHoles: true, timeLimit: ms, seed: 12345 }, onBest: (b) => { tam = !b.unplaced.length; }, stop: () => tam || dur() || gec() > sure || bit?.() });
    return { yer: new Map(r.sheets.map((s) => [s.sheetId, s.placements.map((q) => ({ p: q.partId, deg: q.deg, dx: q.dx, dy: q.dy }))])), eksik: r.unplaced.map((q) => q.partId) };
  };
  const say = (yer) => { const m = new Map(); for (const l of yer.values()) for (const q of l) m.set(q.p, (m.get(q.p) ?? 0) + 1); return m; }, toplam = (yer) => [...yer.values()].reduce((t, l) => t + l.length, 0);
  const sonuc = (yer) => { const m = say(yer); return { saclar: is.saclar.filter((s) => yer.get(s.id)?.length).map((s) => ({ id: s.id, yer: yer.get(s.id) })), sigmayan: [...P.values()].filter((p) => !p.oran).flatMap((p) => Array(Math.max(0, p.adet - (m.get(p.id) ?? 0))).fill({ p: p.id })) }; };
  const kacTakim = (m) => Math.min(...[...P.values()].filter((p) => p.oran).map((p) => Math.floor((m.get(p.id) ?? 0) / p.oran))), sabitTam = (m) => [...P.values()].every((p) => p.oran || (m.get(p.id) ?? 0) >= p.adet);
  // Dolu sacda kalan boşluklara ekler: azar azar, hiçbiri sığmayana kadar
  const ekle = (yer) => {
    const o = new Map([...yer].map(([k, l]) => [k, [...l]])), biten = new Set(); let kez = 0;
    while (!dur() && gec() < sure * 1.3 && toplam(o) < EN_COK_KOPYA) { const bos = bosAlan(o), a = bos.reduce((t, q) => t + net(q.rings), 0), n = new Map([...P.values()].filter((p) => p.oran && !biten.has(p.id)).map((p) => [p.id, Math.min(EN_COK_KOPYA - toplam(o), Math.max(1, Math.min(kez ? 4 : 12, Math.floor((a / net(p.rings)) * 0.3))))])); if (!n.size) break; kez++;
      const r = dene((p) => n.get(p.id) ?? 0, bos), m = say(r.yer); for (const [k, l] of r.yer) o.set(k, [...(o.get(k) ?? []), ...l]); for (const [id, q] of n) if ((m.get(id) ?? 0) < q) biten.add(id); } return o;
  };
  const puan = (yer) => { const m = say(yer), k = sabitTam(m) ? kacTakim(m) : -1; return [k, [...m].reduce((t, [id, n]) => t + n * net(P.get(id).rings), 0)]; };
  let en = null, ep = [-2, 0]; const bak = (yer) => { const q = puan(yer); if (q[0] > ep[0] || (q[0] === ep[0] && q[1] > ep[1] + 1)) { ep = q; en = yer; iyi(sonuc(yer)); return true; } return false; };
  const ilk = dene((p) => (p.oran ? 0 : p.adet), SAC); bak(ilk.yer); if (ilk.eksik.length) return sonuc(ekle(ilk.yer));
  // Tek tip parça, düz sac: düzenli satırlar
  const tek = is.parcalar.length === 1 && don !== 0 && is.saclar.length === 1 && !is.saclar[0].dolu?.length && is.saclar[0].halka.length === 4 ? is.parcalar[0] : null, takim = doldur.reduce((t, p) => t + net(P.get(p.id).rings) * P.get(p.id).oran, 0), adetTakim = doldur.reduce((t, p) => t + P.get(p.id).oran, 0);
  if (tek) { const b = M.bbox([is.saclar[0].halka]); if (!b[0] && !b[1]) { const ust = Math.min(EN_COK_KOPYA, Math.ceil(alanlar / takim) + 2), r = M.arrayNest({ part: { id: tek.id, rings: P.get(tek.id).rings, qty: ust }, qty: ust, sheet: { w: b[2], h: b[3], name: is.saclar[0].ad }, opts: { gap: bosluk, margin: pay, cell, rotStep: 90, timeLimit: 4000 } }), l = r.sheets[0]?.placements.map((q) => ({ p: q.partId, deg: q.deg, dx: q.dx, dy: q.dy })) ?? []; if (l.length && uygunMu(l, tek, is.saclar[0].halka, is)) bak(new Map([[is.saclar[0].id, l]])); } }
  const kalanAlan = alanlar - is.parcalar.reduce((t, p) => t + (P.get(p.id).oran ? 0 : net(P.get(p.id).rings) * p.adet), 0), tavan = Math.min(Math.floor((EN_COK_KOPYA - is.parcalar.reduce((t, p) => t + (P.get(p.id).oran ? 0 : p.adet), 0)) / adetTakim), Math.floor(kalanAlan / takim));
  const adet = (k) => (p) => (p.oran ? p.oran * k : p.adet); let alt = Math.max(0, ep[0]), ust = tavan + 1;
  while (ust - alt > 1 && (!toplam(en) || (!dur() && gec() < sure * 0.6))) { const k = alt + Math.max(1, Math.min(ust - alt - 1, Math.round((ust - alt) * (alt ? 0.5 : 0.7)))), r = dene(adet(k), SAC); bak(r.yer); alt = Math.max(alt, ep[0]); if (r.eksik.length) ust = Math.min(ust, k); if (alt >= ust) ust = alt + 1; }
  // Bir takım daha: karıştırarak
  for (let son = Date.now(); alt < tavan && !dur() && gec() < sure * 0.8 && Date.now() - son < sessiz;) { const r = dene(adet(alt + 1), SAC, sessiz, () => Date.now() - son > sessiz); if (bak(r.yer)) { if (ep[0] > alt) son = Date.now(); alt = Math.max(alt, ep[0]); } else break; }
  if (!dur()) bak(ekle(en)); return sonuc(en);
}
// Düzenli satırlar girişi ve yazının öbür harflerini görmez: bağımsız denetimden geçmeli
function uygunMu(yer, q, halka, is) { const P = { b: [0, 0], sekiller: q.halkalar.map((pts) => ({ type: 'path', pts, closed: true })) }, G = q.girisler.map((yol) => ({ yol })); return !denetle(yer.map((y) => kopya(y, P, G)), halka, { bosluk: is.bosluk, pay: is.pay }).size; }

// is: { parcalar: [{ id, halkalar, girisler, kerf, adet }], saclar: [{ id, ad, halka, artik, dolu }], bosluk, pay, don: 0 | 90 | 15, kose, dizi, doldur: [id], sure, sessiz }
// dolu: sacın kesilmiş yerleri; parçalar onlara `bosluk`, sacın kenarına `pay` kadar uzak durur
// kose: dizmenin başladığı köşe (fl, fr, bl, br), dizi: parçalar önce hangi eksen boyunca sıralanır ('y' ya da 'x').
// Motor hep soldan başlar, önce Y boyunca dizer: sac ve parçalar ona göre çevrilip (gerekirse aynalanıp) verilir, sonuç geri çevrilir. Parça asla aynalı kesilmez
// saclar: önce artıklar, sonra en çok bir yeni sac (istediği kadar açılır). iyi(sonuc): daha iyisi bulundukça. dur(): true olunca biter
// → { saclar: [{ id, yer: [{ p, deg, dx, dy }] }], sigmayan: [{ p }] }
export function yerles(is, iyi = () => {}, dur = () => false) {
  const { kose = 'fl', dizi: eksen = 'y' } = is;
  if (kose !== 'fl' || eksen !== 'y') {
    const sx = kose[1] === 'r' ? -1 : 1, sy = kose[0] === 'b' ? -1 : 1, X = eksen === 'x', yon = sx * sy * (X ? -1 : 1), ileri = ([x, y]) => (X ? [sy * y || 0, sx * x || 0] : [sx * x || 0, sy * y || 0]), ters = ([a, b]) => (X ? [sx * b || 0, sy * a || 0] : [sx * a || 0, sy * b || 0]), B = new Map(), M = MOTOR();
    const geri = (r) => ({ ...r, saclar: r.saclar.map((s) => ({ ...s, yer: s.yer.map((q) => { const c = B.get(s.id), [dx, dy] = ters([q.dx + c[0], q.dy + c[1]]); return { ...q, deg: yon > 0 ? q.deg : (360 - q.deg) % 360, dx, dy }; }) })) });
    const saclar = is.saclar.map((s) => { const h = s.halka.map(ileri), b = M.bbox([h]), koy = (l) => l.map(([x, y]) => [x - b[0], y - b[1]]); B.set(s.id, [b[0], b[1]]); return { ...s, halka: koy(h), dolu: s.dolu?.map((q) => koy(q.map(ileri))) }; });
    return geri(yerles({ ...is, kose: 'fl', dizi: 'y', saclar, parcalar: is.parcalar.map((p) => ({ ...p, halkalar: p.halkalar.map((h) => h.map(ileri)), girisler: p.girisler.map((h) => h.map(ileri)) })) }, (r) => iyi(geri(r)), dur));
  }
  if (is.doldur?.length) return doldurYerles(is, iyi, dur);
  const M = MOTOR(), bas = Date.now(), bosluk = is.bosluk + 0.05, doluVar = is.saclar.some((s) => s.dolu?.length), { pay, don, sure = 20000, sessiz = 3000 } = is, parts = is.parcalar.map((p) => ({ id: p.id, rings: kapladigi(p), qty: p.adet }));
  const boy = Math.max(...is.saclar.map((s) => { const b = M.bbox([s.halka]); return Math.max(b[2] - b[0], b[3] - b[1]); })), cell = boy <= 1200 ? 1 : 2;
  const sheets = is.saclar.map((s) => ({ id: s.id, name: s.ad, rings: doluVar ? bosSac(s.halka, s.dolu, pay - bosluk) : [s.halka], remnant: !!s.artik, qty: s.artik ? 1 : 0 })), cevir = (r) => ({ saclar: r.sheets.filter((s) => s.placements.length).map((s) => ({ id: s.sheetId, yer: s.placements.map((q) => ({ p: q.partId, deg: q.deg, dx: q.dx, dy: q.dy })) })), sigmayan: r.unplaced.map((q) => ({ p: q.partId })) });
  const puan = (r) => r.unplaced.length * 1e9 + r.sheets.length * 1e6 + (r.sheets.at(-1)?.usedLength ?? 0);
  let en = null, ep = Infinity, son = Date.now(); const bak = (r) => { const q = puan(r); if (q < ep) { ep = q; en = r; son = Date.now(); iyi(cevir(r)); } };
  // Tek tip parça, dikdörtgen yeni sac: düzenli satırlar çoğu zaman daha sıkıdır. Döndürme kapalıysa denenmez (satırları ters çevirebilir)
  const dizi = () => {
    if (parts.length !== 1 || parts[0].qty < 4 || don === 0 || is.saclar.length !== 1 || is.saclar[0].artik || dur()) return; const b = M.bbox([is.saclar[0].halka]);
    if (is.saclar[0].halka.length !== 4 || b[0] || b[1]) return; const r = M.arrayNest({ part: parts[0], qty: parts[0].qty, sheet: { w: b[2], h: b[3], name: is.saclar[0].ad }, opts: { gap: bosluk, margin: pay, cell, rotStep: 90, timeLimit: 2000 } }); r.sheets.forEach((s) => { s.sheetId = is.saclar[0].id; });
    // Satır dizimi yalnız en büyük halkaya bakar, girişi ve yazının öbür harflerini görmez: denetimden geçmezse kullanılmaz
    const q = is.parcalar[0], P = { b: [0, 0], sekiller: q.halkalar.map((pts) => ({ type: 'path', pts, closed: true })) }, G = q.girisler.map((yol) => ({ yol })); if (cevir(r).saclar.every((s) => !denetle(s.yer.map((y) => kopya(y, P, G)), is.saclar[0].halka, { bosluk: is.bosluk, pay }).size)) bak(r);
  };
  let ilk = true; const N = { parts, sheets, opts: { gap: bosluk, margin: doluVar ? bosluk : pay, cell, rotStep: don, fillHoles: true, timeLimit: sure, seed: 12345 }, onBest: (r) => { bak(r); if (ilk) { ilk = false; dizi(); } }, stop: () => dur() || Date.now() - son > sessiz || Date.now() - bas > sure };
  bak(M.nest(N)); return cevir(en);
}
