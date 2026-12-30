// Eğri → nokta: kiriş hatası en çok TOL olana kadar böler (noktalar mm olmalı)
import { TOL, parcaUzak } from '../geo/sekil.js';

export function egriBol(f, t0, t1, enAz = 3) {
  const a = f(t0), o = [a];
  const bol = (t, p, u, q, d) => {
    const m = (t + u) / 2, r = f(m);
    const duz = d >= enAz && [0.25, 0.75].every((k) => parcaUzak(f(t + (u - t) * k), p, q) <= TOL) && parcaUzak(r, p, q) <= TOL;
    if (duz || d > 12) { o.push(q); return; }
    bol(t, p, m, r, d + 1); bol(m, r, u, q, d + 1);
  };
  bol(t0, a, t1, f(t1), 0);
  return o;
}
export const kubik = (a, b, c, d) => egriBol((t) => {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => k[0] * a[i] + k[1] * b[i] + k[2] * c[i] + k[3] * d[i]);
}, 0, 1);
