// Çizim araçları: tıkla-götür-tıkla, yazarak ölçü. Ekrandan bağımsız durum makinesi.
import { uzak, parcaUzak, alan, icinde, TAU } from '../geo/sekil.js';
import { kont, kutusu } from '../belge.js';

export const ARACLAR = {
  sec: ['Seç / taşı', 'V'], line: ['Çizgi', 'L'], rect: ['Dikdörtgen', 'R'], circle: ['Daire', 'C'], slot: ['Kanal', 'K'], arc: ['Yay', 'A'], text: ['Yazı', 'T'],
  kirp: ['Kırp', 'X'], yuvarla: ['Köşe yuvarla', 'F'],
};
export const CIZIM = ['line', 'rect', 'circle', 'slot', 'arc'];
export const PARCALAR = {
  flans: ['Flanş', { D: 200, d: 80, n: 4, hd: 18, pcd: 145 }], plaka: ['Delikli plaka', { w: 200, h: 120, r: 10, hd: 14, off: 25 }],
  berkitme: ['Berkitme', { w: 120, h: 120, c: 20 }], kosebent: ['Köşebent (L)', { w: 150, h: 150, t: 50 }],
};
const yuv = (v) => Math.round(v * 100) / 100;

// Üç noktadan yay: a → b, m üzerinden. Doğrusalsa null.
export function ucNokta(a, b, m) {
  const d = 2 * (a[0] * (b[1] - m[1]) + b[0] * (m[1] - a[1]) + m[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-6) return null;
  const k = (p) => p[0] * p[0] + p[1] * p[1];
  const x = (k(a) * (b[1] - m[1]) + k(b) * (m[1] - a[1]) + k(m) * (a[1] - b[1])) / d, y = (k(a) * (m[0] - b[0]) + k(b) * (a[0] - m[0]) + k(m) * (b[0] - a[0])) / d;
  const A = (p) => Math.atan2(p[1] - y, p[0] - x), n = (v) => ((v % TAU) + TAU) % TAU, s = n(A(b) - A(a)), a0 = A(a), sup = n(A(m) - a0) < s ? s : s - TAU;
  return { type: 'arc', x, y, r: Math.hypot(a[0] - x, a[1] - y), b0: (a0 * 180) / Math.PI, b1: ((a0 + sup) * 180) / Math.PI };
}

export class Araclar {
  arac = 'sec'; pts = []; yazilan = []; alanNo = 0; yaricap = 5;
  constructor(belge) { this.belge = belge; }
  sifirla() { this.pts = []; this.yazilan = []; this.alanNo = 0; }
  sayi(i) { const v = parseFloat((this.yazilan[i] || '').replace(',', '.')); return Number.isFinite(v) ? v : null; }
  alanlar() {
    if (!this.pts.length) return [];
    switch (this.arac) {
      case 'line': return ['Uzunluk', 'Açı°']; case 'rect': return ['En', 'Boy']; case 'circle': return ['Çap'];
      case 'slot': return this.pts.length === 1 ? ['Eksen boyu', 'Açı°'] : ['Genişlik'];
      case 'arc': return this.pts.length === 1 ? ['Kiriş', 'Açı°'] : ['Yarıçap']; default: return [];
    }
  }
  #uzunlukAci() { return this.arac === 'line' || ((this.arac === 'slot' || this.arac === 'arc') && this.pts.length === 1); }
  hedef(p) {
    const a = this.pts[this.pts.length - 1]; if (!a || !p) return p;
    const n0 = this.sayi(0), n1 = this.sayi(1);
    if (this.#uzunlukAci()) {
      if (n0 === null && n1 === null) return p;
      const l = n0 ?? uzak(a, p), g = n1 === null ? Math.atan2(p[1] - a[1], p[0] - a[0]) : (n1 * Math.PI) / 180;
      return [a[0] + l * Math.cos(g), a[1] + l * Math.sin(g)];
    }
    if (this.arac === 'rect') return [n0 === null ? p[0] : a[0] + n0 * (p[0] < a[0] ? -1 : 1), n1 === null ? p[1] : a[1] + n1 * (p[1] < a[1] ? -1 : 1)];
    return p;
  }
  #cap(p) { return this.sayi(0) ?? yuv(2 * uzak(this.pts[0], p)); }
  #gen(p) { const n = this.sayi(0); if (n !== null) return n; const [a, b] = this.pts, L = uzak(a, b) || 1; return yuv((2 * Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1]))) / L); }
  #yay(p) {
    const [a, b] = this.pts, r = this.sayi(0), s = ucNokta(a, b, p); if (r === null || !s) return s;
    const L = uzak(a, b); if (r < L / 2 - 1e-9) return null;
    // yazılan yarıçap: imlecin olduğu tarafa, imlecin seçtiği kısa ya da uzun yay
    const uzun = Math.abs(s.b1 - s.b0) > 180, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = Math.sign(-u[1] * (p[0] - a[0]) + u[0] * (p[1] - a[1])) || 1;
    const h = Math.sqrt(Math.max(0, r * r - (L * L) / 4)), k = t * (uzun ? r + h : r - h), m = [(a[0] + b[0]) / 2 - u[1] * k, (a[1] + b[1]) / 2 + u[0] * k];
    return ucNokta(a, b, m);
  }
  canli(p) {
    const a = this.pts[this.pts.length - 1];
    if (this.arac === 'circle') return [this.#cap(p)];
    if (this.arac === 'slot' && this.pts.length === 2) return [this.#gen(p)];
    if (this.arac === 'arc' && this.pts.length === 2) return [this.#yay(p)?.r ?? 0];
    if (this.arac === 'rect') return [Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])];
    return [uzak(a, p), (Math.atan2(p[1] - a[1], p[0] - a[0]) * 180) / Math.PI];
  }
  hayalet(p) {
    if (!p || !this.pts.length) return null;
    const a = this.pts[0];
    switch (this.arac) {
      case 'line': return { type: 'path', pts: [...this.pts, p], closed: false };
      case 'rect': return { type: 'rect', x: Math.min(a[0], p[0]), y: Math.min(a[1], p[1]), w: Math.abs(p[0] - a[0]), h: Math.abs(p[1] - a[1]), r: 0 };
      case 'circle': return { type: 'circle', x: a[0], y: a[1], d: this.#cap(p) };
      case 'slot': return this.pts.length === 1 ? { type: 'path', pts: [a, p], closed: false } : { type: 'slot', a, b: this.pts[1], w: this.#gen(p) };
      case 'arc': return this.pts.length === 1 ? { type: 'path', pts: [a, p], closed: false } : this.#yay(p);
      default: return null;
    }
  }
  // p: yakalanmış imleç konumu
  tikla(ham) {
    const p = this.hedef(ham); if (!p) return;
    const ilerle = () => { this.pts = [...this.pts, p]; this.yazilan = []; this.alanNo = 0; };
    if (!this.pts.length) return ilerle();
    const son = this.pts[this.pts.length - 1];
    if (this.arac === 'line') {
      if (this.pts.length > 2 && uzak(p, this.pts[0]) < 1e-6) { this.belge.ekle([{ type: 'path', pts: this.pts, closed: true }]); return this.sifirla(); }
      return uzak(p, son) < 1e-6 ? undefined : ilerle();
    }
    if ((this.arac === 'slot' || this.arac === 'arc') && this.pts.length === 1) return uzak(p, son) < 0.01 ? undefined : ilerle();
    const g = this.hayalet(p);
    if (!g || (g.type === 'rect' && (g.w < 0.01 || g.h < 0.01)) || (g.type === 'circle' && !(g.d >= 0.01)) || (g.type === 'slot' && !(g.w >= 0.01))) return;
    this.belge.ekle([g]); this.sifirla();
  }
  cizgiBitir() { if (this.arac === 'line' && this.pts.length > 1) this.belge.ekle([{ type: 'path', pts: this.pts, closed: false }]); this.sifirla(); }
}

// Tıklanan şekil: önce kenara yakınlık, sonra içinde olduğu en küçük kontur
export function vur(sekiller, p, tol) {
  let e = null, bd = tol, ic = null, ba = Infinity;
  for (const s of sekiller) {
    const b = kutusu(s); if (p[0] < b[0] - tol || p[0] > b[2] + tol || p[1] < b[1] - tol || p[1] > b[3] + tol) continue;
    for (const c of kont(s)) {
      for (let i = c.closed ? 0 : 1; i < c.pts.length; i++) { const d = parcaUzak(p, c.pts[(i || c.pts.length) - 1], c.pts[i]); if (d < bd) { bd = d; e = s; } }
      if (c.closed && icinde(p, c.pts)) { const a = alan(c.pts); if (a < ba) { ba = a; ic = s; } }
    }
  }
  return e ?? ic;
}
// Yuvarlanabilecek en yakın köşe
export function koseBul(sekiller, p, tol) {
  let e = null, bd = tol;
  for (const s of sekiller) {
    const b = kutusu(s); if (p[0] < b[0] - tol || p[0] > b[2] + tol || p[1] < b[1] - tol || p[1] > b[3] + tol) continue;
    kont(s).forEach((c, konturNo) => c.pts.forEach((q, no) => {
      const d = uzak(p, q), n = c.pts.length; if (d >= bd || (!c.closed && (!no || no === n - 1))) return;
      const a = c.pts[(no + n - 1) % n], z = c.pts[(no + 1) % n], f = Math.atan2(q[1] - a[1], q[0] - a[0]) - Math.atan2(z[1] - q[1], z[0] - q[0]);
      if (Math.abs(Math.atan2(Math.sin(f), Math.cos(f))) > 0.26) { bd = d; e = { s, konturNo, no, p: q }; }
    }));
  }
  return e;
}
