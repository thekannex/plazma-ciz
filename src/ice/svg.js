// SVG → konturlar (mm, Y yukarı). Birimsiz ölçüde 96 px = 1 inç.
import { TAU, yayNoktalari, uzak } from '../geo/sekil.js';
import { birlestir } from '../geo/analiz.js';
import { kubik } from './egri.js';
import { DosyaHatasi } from './dxf.js';

const PX = 25.4 / 96, UZUN = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: PX, '': PX };
const carp = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const sayilar = (s) => (String(s ?? '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(Number);

function donusum(s) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, ad, ic] of String(s ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = sayilar(ic), r = ((a[0] || 0) * Math.PI) / 180;
    let k = null;
    if (ad === 'matrix' && a.length === 6) k = a;
    else if (ad === 'translate') k = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (ad === 'scale') k = [a[0], 0, 0, a[1] ?? a[0], 0, 0];
    else if (ad === 'rotate') { const c = Math.cos(r), n = Math.sin(r), x = a[1] || 0, y = a[2] || 0; k = [c, n, -n, c, x - c * x + n * y, y - n * x - c * y]; } else if (ad === 'skewX') k = [1, 0, Math.tan(r), 1, 0, 0];
    else if (ad === 'skewY') k = [1, Math.tan(r), 0, 1, 0, 0];
    if (!k) throw new DosyaHatasi('SVG dönüşümü anlaşılmadı: ' + ad);
    m = carp(m, k);
  }
  return m;
}

// Uç noktalı yay → noktalar (SVG 1.1 F.6)
function yay(p, rx, ry, aci, buyuk, yon, q, olcek) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || uzak(p, q) < 1e-12) return [p, q];
  const f = (aci * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f), dx = (p[0] - q[0]) / 2, dy = (p[1] - q[1]) / 2;
  const x = c * dx + s * dy, y = -s * dx + c * dy, l = (x * x) / (rx * rx) + (y * y) / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const pay = rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x;
  const k = (buyuk === yon ? -1 : 1) * Math.sqrt(Math.max(0, pay / (rx * rx * y * y + ry * ry * x * x)));
  const cx = (k * rx * y) / ry, cy = (-k * ry * x) / rx, X = c * cx - s * cy + (p[0] + q[0]) / 2, Y = s * cx + c * cy + (p[1] + q[1]) / 2;
  const a0 = Math.atan2((y - cy) / ry, (x - cx) / rx); let d = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - a0;
  if (yon && d < 0) d += TAU; if (!yon && d > 0) d -= TAU;
  const o = yayNoktalari(0, 0, 1, a0, a0 + d, olcek * Math.max(rx, ry)).map(([u, v]) => [X + rx * u * c - ry * v * s, Y + rx * u * s + ry * v * c]);
  o[0] = p; o[o.length - 1] = q;
  return o;
}

function yolOku(d, m, olcek, cikar) {
  const T = (p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  let i = 0, k = '', p = [0, 0], bas = [0, 0], c = null, son = null; // son: önceki eğrinin denetim noktası
  const atla = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
  const sayi = () => {
    atla();
    const e = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(d.slice(i, i + 40));
    if (!e) throw new DosyaHatasi('SVG yolu bozuk: "' + d.slice(i, i + 12) + '"');
    i += e[0].length; return Number(e[0]);
  };
  const bayrak = () => { atla(); const e = d[i++]; if (e !== '0' && e !== '1') throw new DosyaHatasi('SVG yolu bozuk (yay)'); return e === '1'; };
  const nokta = (g) => { const x = sayi(), y = sayi(); return g ? [p[0] + x, p[1] + y] : [x, y]; };
  const bitir = (kap) => { if (c && c.length > 1) cikar(c, kap); c = null; };
  const ekle = (n) => { c ??= [T(p)]; c.push(...n); };
  for (;;) {
    atla();
    if (i >= d.length) break;
    if (/[a-z]/i.test(d[i])) k = d[i++]; else if (!k || /z/i.test(k)) throw new DosyaHatasi('SVG yolu bozuk');
    const g = k === k.toLowerCase(), K = k.toUpperCase();
    let yeniSon = null;
    if (K === 'M') { bitir(false); p = nokta(g); bas = p; k = g ? 'l' : 'L'; } else if (K === 'Z') { bitir(true); p = bas; } else if (K === 'L') { const q = nokta(g); ekle([T(q)]); p = q; } else if (K === 'H') { const x = sayi(), q = [g ? p[0] + x : x, p[1]]; ekle([T(q)]); p = q; } else if (K === 'V') { const y = sayi(), q = [p[0], g ? p[1] + y : y]; ekle([T(q)]); p = q; } else if (K === 'C' || K === 'S') {
      const a = K === 'C' ? nokta(g) : son?.t === 'C' ? [2 * p[0] - son.p[0], 2 * p[1] - son.p[1]] : p, b = nokta(g), q = nokta(g);
      ekle(kubik(T(p), T(a), T(b), T(q)).slice(1)); p = q; yeniSon = { t: 'C', p: b };
    } else if (K === 'Q' || K === 'T') {
      const a = K === 'Q' ? nokta(g) : son?.t === 'Q' ? [2 * p[0] - son.p[0], 2 * p[1] - son.p[1]] : p, q = nokta(g), ara = (u) => [u[0] + (2 / 3) * (a[0] - u[0]), u[1] + (2 / 3) * (a[1] - u[1])];
      ekle(kubik(T(p), T(ara(p)), T(ara(q)), T(q)).slice(1)); p = q; yeniSon = { t: 'Q', p: a };
    } else if (K === 'A') { const rx = sayi(), ry = sayi(), a = sayi(), b = bayrak(), y = bayrak(), q = nokta(g); ekle(yay(p, rx, ry, a, b, y, q, olcek).slice(1).map(T)); p = q; } else throw new DosyaHatasi('SVG yolunda bilinmeyen komut: ' + k);
    son = yeniSon;
  }
  bitir(false);
}

export function svgOku(metin, { DOMParser: P = globalThis.DOMParser } = {}) {
  const belge = new P().parseFromString(metin, 'image/svg+xml'), kok = belge.documentElement;
  if (!kok || kok.localName?.toLowerCase() !== 'svg' || belge.querySelector('parsererror')) throw new DosyaHatasi('SVG okunamadı');
  const uzunluk = (s) => { const e = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*(mm|cm|in|pt|pc|px|)\s*$/i.exec(s ?? ''); return e ? { mm: Number(e[1]) * UZUN[e[2].toLowerCase()], gercek: !!e[2] && e[2].toLowerCase() !== 'px' } : null; };
  const w = uzunluk(kok.getAttribute('width')), h = uzunluk(kok.getAttribute('height')), vb = sayilar(kok.getAttribute('viewBox'));
  const oran = []; if (vb.length === 4) { if (w && vb[2] > 0) oran.push(w.mm / vb[2]); if (h && vb[3] > 0) oran.push(h.mm / vb[3]); }
  const o = oran.length ? Math.min(...oran) : PX, birim = (w?.gercek || h?.gercek) ? 'mm' : 'yok';
  const acik = [], kapali = [], atlanan = {};
  const cikar = (pts, kap) => { if (kap) { if (uzak(pts[0], pts[pts.length - 1]) < 1e-6) pts.pop(); if (pts.length > 1) kapali.push({ pts, closed: true }); } else acik.push(pts); };
  const gez = (e, ust, yol) => {
    const t = e.localName, a = (n, v = 0) => { const s = e.getAttribute(n); if (s === null || s === '') return v; const q = uzunluk(s); return q && /[a-z]/i.test(s.replace(/e[+-]?\d/i, '')) ? q.mm / PX : parseFloat(s); };
    if (['defs', 'clipPath', 'mask', 'pattern', 'marker', 'style', 'title', 'desc', 'metadata', 'script', 'linearGradient', 'radialGradient', 'filter', 'namedview'].includes(t)) return;
    if (t === 'symbol' && !yol.length) return;
    if (e.getAttribute('display') === 'none' || /display\s*:\s*none/.test(e.getAttribute('style') ?? '')) return;
    const m = carp(ust, donusum(e.getAttribute('transform'))), olcek = Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]), Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])));
    const ciz = (d) => yolOku(d, m, olcek * Math.SQRT2, cikar);
    if (['svg', 'g', 'a', 'symbol', 'switch'].includes(t)) for (const c of e.children) gez(c, m, yol);
    else if (t === 'use') {
      const id = (e.getAttribute('href') ?? e.getAttribute('xlink:href') ?? '').slice(1), h2 = id && !yol.includes(id) && [...belge.querySelectorAll('[id]')].find((q) => q.getAttribute('id') === id);
      if (h2 && yol.length < 20) gez(h2, carp(m, [1, 0, 0, 1, a('x'), a('y')]), [...yol, id]); else atlanan.use = (atlanan.use ?? 0) + 1;
    } else if (t === 'path') { const d = e.getAttribute('d'); if (d) ciz(d); } else if (t === 'rect') {
      const x = a('x'), y = a('y'), W = a('width'), H = a('height'); let rx = a('rx', NaN), ry = a('ry', NaN);
      if (!(W > 0 && H > 0)) return;
      if (Number.isNaN(rx)) rx = Number.isNaN(ry) ? 0 : ry; if (Number.isNaN(ry)) ry = rx;
      rx = Math.min(rx, W / 2); ry = Math.min(ry, H / 2);
      ciz(rx > 0 && ry > 0 ? `M${x + rx} ${y}H${x + W - rx}A${rx} ${ry} 0 0 1 ${x + W} ${y + ry}V${y + H - ry}A${rx} ${ry} 0 0 1 ${x + W - rx} ${y + H}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + H - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}h${W}v${H}h${-W}Z`);
    } else if (t === 'circle' || t === 'ellipse') {
      const x = a('cx'), y = a('cy'), rx = t === 'circle' ? a('r') : a('rx'), ry = t === 'circle' ? rx : a('ry');
      if (rx > 0 && ry > 0) ciz(`M${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`);
    } else if (t === 'line') ciz(`M${a('x1')} ${a('y1')}L${a('x2')} ${a('y2')}`);
    else if (t === 'polygon' || t === 'polyline') { const n = sayilar(e.getAttribute('points')); if (n.length >= 4) ciz('M' + n.slice(0, n.length - (n.length % 2)).join(' ') + (t === 'polygon' ? 'Z' : '')); } else if (['text', 'image', 'foreignObject'].includes(t)) atlanan[t] = (atlanan[t] ?? 0) + 1;
  };
  gez(kok, [o, 0, 0, -o, 0, 0], []);
  const cizgi = acik.filter((c) => c.some((p) => uzak(p, c[0]) > 1e-6));
  return { konturlar: [...kapali, ...birlestir(cizgi, 0.05).map((c) => ({ pts: c.pts, closed: c.closed }))], birim, atlanan };
}
