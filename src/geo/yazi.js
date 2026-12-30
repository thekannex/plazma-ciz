// Yazı → kontur. Yazı tipi bir kez verilir (Node testinde dosyadan, programda köprüden).
import * as opentype from '../../node_modules/opentype.js/dist/opentype.mjs';
import { kubik } from '../ice/egri.js';
import { uzak, alan } from './sekil.js';

let tip = null, C = null;
// ClipperLib: "Ç" gibi harflerde kuyruk ile gövde ayrı çizilir, üst üste biner; tek dış hatta birleştirilir
export function yaziTipi(arrayBuffer, ClipperLib) { tip = opentype.parse(arrayBuffer); C = ClipperLib; }

const K = 1e5;
function birlestir(ks) {
  const c = new C.Clipper(), o = new C.Paths();
  c.AddPaths(ks.map((k) => k.pts.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))), C.PolyType.ptSubject, true);
  if (!c.Execute(C.ClipType.ctUnion, o, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero)) throw new Error('Yazı dış hattı birleştirilemedi');
  return o.map((p) => ({ pts: p.map((q) => [q.X / K, q.Y / K]), closed: true })).filter((k) => alan(k.pts) > 1e-3);
}

// yukseklik: büyük harf (H) yüksekliği, mm. Taban çizgisi y = 0, sol kenar x = 0.
export function yaziKonturu(metin, yukseklik) {
  if (!tip) throw new Error('Yazı tipi yüklenmedi');
  const buyuk = tip.charToGlyph('H').getMetrics().yMax / tip.unitsPerEm, o = [];
  String(metin).split('\n').forEach((satir, n) => {
    const yol = tip.getPath(satir, 0, 0, yukseklik / buyuk), y = -n * yukseklik * 1.6;
    let c = null, p = [0, 0];
    const f = (a, b) => [a, y - b];
    const bitir = () => {
      if (c) {
        while (c.length > 1 && uzak(c[0], c[c.length - 1]) < 1e-6) c.pop();
        if (c.length > 2 && alan(c) > 1e-6) o.push({ pts: c, closed: true });
      }
      c = null;
    };
    for (const k of yol.commands) {
      if (k.type === 'Z') { bitir(); continue; }
      const q = f(k.x, k.y);
      if (k.type === 'M') { bitir(); c = [q]; } else if (k.type === 'L') c.push(q);
      else if (k.type === 'C') c.push(...kubik(p, f(k.x1, k.y1), f(k.x2, k.y2), q).slice(1));
      else { const a = f(k.x1, k.y1), t = (u) => [u[0] + (2 / 3) * (a[0] - u[0]), u[1] + (2 / 3) * (a[1] - u[1])]; c.push(...kubik(p, t(p), t(q), q).slice(1)); }
      p = q;
    }
    bitir();
  });
  return birlestir(o);
}
// Yazı tipinde olmayan harfler (boş kutu olarak kesilmesin)
export function eksikHarfler(metin) {
  return tip ? [...new Set([...String(metin)].filter((h) => h.trim() && tip.charToGlyphIndex(h) === 0))] : [];
}
