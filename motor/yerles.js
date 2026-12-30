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

// is: { parcalar: [{ id, halkalar, girisler, kerf, adet }], saclar: [{ id, ad, halka, artik }], bosluk, pay, don: 0 | 90 | 15, ters, sure, sessiz }
// ters: sıfır köşesi sağda. Motor hep sola dizer; sac ve parçalar yarım tur çevrilip verilir, sonuç geri çevrilir, iş sıfıra yakın toplanır
// saclar: önce artıklar, sonra en çok bir yeni sac (istediği kadar açılır). iyi(sonuc): daha iyisi bulundukça. dur(): true olunca biter
// → { saclar: [{ id, yer: [{ p, deg, dx, dy }] }], sigmayan: [{ p }] }
export function yerles(is, iyi = () => {}, dur = () => false) {
  if (is.ters) {
    const eksi = (l) => l.map(([x, y]) => [-x || 0, -y || 0]), B = new Map(), M = MOTOR(), geri = (r) => ({ ...r, saclar: r.saclar.map((s) => ({ ...s, yer: s.yer.map((q) => ({ ...q, dx: B.get(s.id)[0] - q.dx, dy: B.get(s.id)[1] - q.dy })) })) });
    const saclar = is.saclar.map((s) => { const b = M.bbox([s.halka]), c = [b[0] + b[2], b[1] + b[3]]; B.set(s.id, c); return { ...s, halka: s.halka.map(([x, y]) => [c[0] - x, c[1] - y]) }; });
    return geri(yerles({ ...is, ters: false, saclar, parcalar: is.parcalar.map((p) => ({ ...p, halkalar: p.halkalar.map(eksi), girisler: p.girisler.map(eksi) })) }, (r) => iyi(geri(r)), dur));
  }
  const M = MOTOR(), bas = Date.now(), bosluk = is.bosluk + 0.05, { pay, don, sure = 20000, sessiz = 3000 } = is, parts = is.parcalar.map((p) => ({ id: p.id, rings: kapladigi(p), qty: p.adet }));
  const boy = Math.max(...is.saclar.map((s) => { const b = M.bbox([s.halka]); return Math.max(b[2] - b[0], b[3] - b[1]); })), cell = boy <= 1200 ? 1 : 2;
  const sheets = is.saclar.map((s) => ({ id: s.id, name: s.ad, rings: [s.halka], remnant: !!s.artik, qty: s.artik ? 1 : 0 })), cevir = (r) => ({ saclar: r.sheets.filter((s) => s.placements.length).map((s) => ({ id: s.sheetId, yer: s.placements.map((q) => ({ p: q.partId, deg: q.deg, dx: q.dx, dy: q.dy })) })), sigmayan: r.unplaced.map((q) => ({ p: q.partId })) });
  const puan = (r) => r.unplaced.length * 1e9 + r.sheets.length * 1e6 + (r.sheets.at(-1)?.usedLength ?? 0);
  let en = null, ep = Infinity, son = Date.now(); const bak = (r) => { const q = puan(r); if (q < ep) { ep = q; en = r; son = Date.now(); iyi(cevir(r)); } };
  // Tek tip parça, dikdörtgen yeni sac: düzenli satırlar çoğu zaman daha sıkıdır. Döndürme kapalıysa denenmez (satırları ters çevirebilir)
  const dizi = () => {
    if (parts.length !== 1 || parts[0].qty < 4 || don === 0 || is.saclar.length !== 1 || is.saclar[0].artik || dur()) return; const b = M.bbox([is.saclar[0].halka]);
    if (is.saclar[0].halka.length !== 4 || b[0] || b[1]) return; const r = M.arrayNest({ part: parts[0], qty: parts[0].qty, sheet: { w: b[2], h: b[3], name: is.saclar[0].ad }, opts: { gap: bosluk, margin: pay, cell, rotStep: 90, timeLimit: 2000 } }); r.sheets.forEach((s) => { s.sheetId = is.saclar[0].id; });
    // Satır dizimi yalnız en büyük halkaya bakar, girişi ve yazının öbür harflerini görmez: denetimden geçmezse kullanılmaz
    const q = is.parcalar[0], P = { b: [0, 0], sekiller: q.halkalar.map((pts) => ({ type: 'path', pts, closed: true })) }, G = q.girisler.map((yol) => ({ yol })); if (cevir(r).saclar.every((s) => !denetle(s.yer.map((y) => kopya(y, P, G)), is.saclar[0].halka, { bosluk: is.bosluk, pay }).size)) bak(r);
  };
  let ilk = true; const N = { parts, sheets, opts: { gap: bosluk, margin: pay, cell, rotStep: don, fillHoles: true, timeLimit: sure, seed: 12345 }, onBest: (r) => { bak(r); if (ilk) { ilk = false; dizi(); } }, stop: () => dur() || Date.now() - son > sessiz || Date.now() - bas > sure };
  bak(M.nest(N)); return cevir(en);
}
