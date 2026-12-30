// Yakalama: uç, orta, merkez, çeyrek ve hiza; hiçbiri yoksa ızgara
import { donusum, kutu, uzak } from '../geo/sekil.js';
import { kont } from '../belge.js';

const orta = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function noktalar(s) {
  const o = [], ekle = (p, k) => o.push([p[0], p[1], k]);
  const koseler = (q, kapali) => q.forEach((p, i) => { ekle(p, 'uç'); const n = q[i + 1] ?? (kapali ? q[0] : null); if (n) ekle(orta(p, n), 'orta'); });
  if (s.type === 'text') { const b = kutu(kont(s)); if (Number.isFinite(b[0])) koseler([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], true); return o; }
  if (s.type === 'slot') { ekle(s.a, 'merkez'); ekle(s.b, 'merkez'); ekle(orta(s.a, s.b), 'orta'); return o; }
  if (s.type === 'rect' || s.type === 'plaka') { const q = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].map(donusum(s)); koseler(q, true); ekle(orta(q[0], q[2]), 'merkez'); }
  if (s.type === 'circle' || s.type === 'flans') { const r = (s.d && s.type === 'circle' ? s.d : s.D) / 2; const q = s.oran, f = donusum(s); [[r, 0], [0, r], [-r, 0], [0, -r]].forEach((v) => ekle(q ? f([v[0], v[1] * q]) : [s.x + v[0], s.y + v[1]], 'çeyrek')); }
  if (s.type === 'arc') { const p = kont(s)[0].pts; ekle(p[0], 'uç'); ekle(p[p.length - 1], 'uç'); ekle([s.x, s.y], 'merkez'); return o; }
  if (s.type === 'rect') return o;
  kont(s).forEach((c, i) => {
    if (s.type === 'plaka' && !i) return;
    if (c.pts.length <= 40) koseler(c.pts, c.closed);
    else { if (!c.closed) { ekle(c.pts[0], 'uç'); ekle(c.pts[c.pts.length - 1], 'uç'); } const b = kutu([c]); ekle([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], 'merkez'); }
  });
  return o;
}
const bellek = new WeakMap();
export const yakalamaNoktalari = (sekiller) => sekiller.flatMap((s) => { let n = bellek.get(s); if (!n) bellek.set(s, (n = noktalar(s))); return n; });

// Seçilen ızgara (mm); 0: yakınlığa göre kendiliğinden
export const IZGARALAR = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
let sabit = 0;
export function izgaraSec(g) { sabit = IZGARALAR.includes(g) ? g : 0; return sabit; }
export function izgara(s) { if (sabit) return sabit; for (const g of [1, 5, 10, 50, 100, 500]) if (g * s >= 9) return g; return 1000; }
// Çizilen aralık: seçilen ızgara ekranda çok sık kalırsa katları çizilir, yakalama yine seçilen ızgaraya olur
export function izgaraCizgi(s) { let g = izgara(s); if (!sabit) return g * (g * s < 14 ? 5 : 1); while (g * s < 6) g *= 10; return g; }

// p: imleç (mm); s: px/mm; pts: çizilmekte olan noktalar; gorunen: [x0,y0,x1,y1]
export function yakala(p, s, SP, pts, gorunen) {
  const son = pts[pts.length - 1], kendi = pts.map((q, i) => [q[0], q[1], i === 0 && pts.length > 2 ? 'kapat' : 'uç']);
  let b = null, bd = 11 / s;
  for (const l of [SP, kendi]) for (const q of l) {
    if (q[2] === 'uç' && son && uzak(q, son) < 1e-6) continue;
    const d = uzak(p, q); if (d < bd) { bd = d; b = q; }
  }
  if (b) return { p: [b[0], b[1]], k: b[2], g: [] };
  const g = izgara(s), o = [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g], gs = [], at = 7 / s;
  for (const i of [0, 1]) {
    let m = null, md = at;
    const bak = (q) => { const d = Math.abs(q[i] - p[i]) - (q === son ? at * 0.3 : 0); if (d < md) { md = d; m = q; } };
    if (son) bak(son);
    for (const q of SP) if (q[0] >= gorunen[0] && q[0] <= gorunen[2] && q[1] >= gorunen[1] && q[1] <= gorunen[3]) bak(q);
    if (m) { o[i] = m[i]; gs.push(m); }
  }
  return { p: o, k: gs.length ? 'hiza' : '', g: gs };
}
