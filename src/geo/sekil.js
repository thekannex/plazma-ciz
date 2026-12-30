// Şekiller → konturlar. Nokta = [x, y] mm; Kontur = { pts, closed } (kapalıda ilk nokta sonda tekrarlanmaz).
// oran: daire, flanş ve yayda boy / en, yazıda harflerin en esnemesi (yoksa 1). Flanşın cıvata delikleri oval olmaz, yalnız yerleri esner.
// Yer: x, y (dayanak noktası) + aci (derece) + ayna. path / import / slot noktalarını kendisi taşır.
import { yaziKonturu } from './yazi.js';

export const TAU = Math.PI * 2;
export const TOL = 0.02; // kiriş hatası (mm)
export const uzak = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// olcek: noktalar sonradan büyütülecekse kiriş hatası son ölçüde hesaplanır
export function yayNoktalari(x, y, r, a0, a1, olcek = 1) {
  const adim = 2 * Math.acos(Math.max(0.5, 1 - TOL / Math.max(r * olcek, 0.05)));
  let n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / adim));
  if (Math.abs(Math.abs(a1 - a0) - TAU) < 1e-9) n = Math.ceil(n / 4) * 4; // tam çember: dört uç nokta tam ölçüde
  const o = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return o;
}
export const cember = (x, y, d) => ({ pts: yayNoktalari(x, y, d / 2, 0, TAU).slice(0, -1), closed: true });

export function dikdortgen(x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  if (!r) return { pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true };
  const q = Math.PI / 2, o = [];
  [...yayNoktalari(x + w - r, y + r, r, -q, 0), ...yayNoktalari(x + w - r, y + h - r, r, 0, q),
    ...yayNoktalari(x + r, y + h - r, r, q, 2 * q), ...yayNoktalari(x + r, y + r, r, 2 * q, 3 * q)]
    .forEach((p) => { if (!o.length || uzak(o[o.length - 1], p) > 1e-9) o.push(p); });
  if (uzak(o[0], o[o.length - 1]) < 1e-9) o.pop();
  return { pts: o, closed: true };
}

// Oval: yarı eksenler rx, ry
const oval = (rx, ry) => ({ pts: yayNoktalari(0, 0, 1, 0, TAU, Math.max(rx, ry)).slice(0, -1).map((p) => [p[0] * rx, p[1] * ry]), closed: true });

// Hazır parçalar: dayanak (0,0) çevresinde, döndürülmemiş
const YEREL = {
  rect: (s) => [dikdortgen(0, 0, s.w, s.h, s.r)],
  circle: (s) => [s.oran ? oval(s.d / 2, (s.d / 2) * s.oran) : cember(0, 0, s.d)],
  arc: (s) => { const o = s.oran ?? 1, pts = yayNoktalari(0, 0, s.r, (s.b0 * Math.PI) / 180, (s.b1 * Math.PI) / 180, Math.max(1, o)); return [{ pts: o === 1 ? pts : pts.map((p) => [p[0], p[1] * o]), closed: false }]; },
  // Genişletilen yazı önce büyük üretilir, sonra küçültülür: eğriler köşeli kalmaz
  text: (s) => { if (!s.oran) return yaziKonturu(s.metin, s.h); const m = Math.max(1, s.oran); return yaziKonturu(s.metin, s.h * m).map((k) => ({ ...k, pts: k.pts.map((p) => [(p[0] / m) * s.oran, p[1] / m]) })); },
  flans: (s) => {
    const e = s.oran ?? 1, c = (d) => (e === 1 ? cember(0, 0, d) : oval(d / 2, (d / 2) * e)), o = [c(s.D)];
    if (s.d > 0) o.push(c(s.d));
    if (s.hd > 0) for (let i = 0; i < s.n; i++) { const a = (TAU * (i + 0.5)) / s.n; o.push(cember((s.pcd / 2) * Math.cos(a), (s.pcd / 2) * Math.sin(a) * e, s.hd)); }
    return o;
  },
  plaka: (s) => {
    const o = [dikdortgen(0, 0, s.w, s.h, s.r)], k = s.off;
    if (s.hd > 0) [[k, k], [s.w - k, k], [s.w - k, s.h - k], [k, s.h - k]].forEach((p) => o.push(cember(p[0], p[1], s.hd)));
    return o;
  },
  berkitme: (s) => {
    const c = Math.min(s.c, s.w - 0.01, s.h - 0.01);
    return [{ pts: c > 0 ? [[c, 0], [s.w, 0], [0, s.h], [0, c]] : [[0, 0], [s.w, 0], [0, s.h]], closed: true }];
  },
  kosebent: (s) => [{ pts: [[0, 0], [s.w, 0], [s.w, s.t], [s.t, s.t], [s.t, s.h], [0, s.h]], closed: true }],
};
export const PARAMETRELI = Object.keys(YEREL);

export function donusum(s) {
  const a = ((s.aci || 0) * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a), m = s.ayna ? -1 : 1;
  return (p) => { const x = p[0] * m, y = p[1]; return [s.x + x * c - y * k, s.y + x * k + y * c]; };
}

export function konturlar(s) {
  if (s.type === 'path') return [{ pts: s.pts, closed: s.closed }];
  if (s.type === 'import') return s.cs;
  if (s.type === 'slot') {
    const a = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]), q = Math.PI / 2, r = s.w / 2;
    return [{ pts: [...yayNoktalari(s.b[0], s.b[1], r, a - q, a + q), ...yayNoktalari(s.a[0], s.a[1], r, a + q, a + 3 * q)], closed: true }];
  }
  const y = YEREL[s.type];
  if (!y) throw new Error('Bilinmeyen şekil: ' + s.type);
  const f = donusum(s);
  return y(s).map((c) => ({ pts: c.pts.map(f), closed: c.closed }));
}

// Noktaları f ile dönüştürür (path / import / slot)
export function noktaIsle(s, f) {
  if (s.type === 'path') return { ...s, pts: s.pts.map(f) };
  if (s.type === 'import') return { ...s, cs: s.cs.map((c) => ({ pts: c.pts.map(f), closed: c.closed })) };
  if (s.type === 'slot') return { ...s, a: f(s.a), b: f(s.b) };
  return null;
}
export const tasi = (s, dx, dy) => noktaIsle(s, (p) => [p[0] + dx, p[1] + dy]) ?? { ...s, x: s.x + dx, y: s.y + dy };

export function kutu(cs) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of cs) for (const p of c.pts) {
    if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1];
    if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1];
  }
  return b;
}
export const alan = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return Math.abs(a / 2); };
export const boy = (c) => { let l = 0; for (let i = 1; i < c.pts.length; i++) l += uzak(c.pts[i - 1], c.pts[i]); return c.closed ? l + uzak(c.pts[0], c.pts[c.pts.length - 1]) : l; };
export function icinde(p, q) {
  let k = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) k = !k;
  return k;
}
export function parcaUzak(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return uzak(p, [a[0] + t * dx, a[1] + t * dy]);
}
