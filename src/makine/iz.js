// Süren kesimin ekrandaki izi: hangi kontur kesildi, torç yolun neresinde
import { kesimYolu } from '../geo/kural.js';
import { estimateTimes } from './tablet/job/precheck.js';

// p'nin yol üstündeki izdüşümü; from parçasından öncesine bakılmaz (kapanışta başa sıçramasın). 3 mm'den uzaksa null
export function ilerle(yol, p, from = 0) {
  const l = []; let en = 3;
  for (let i = from; i < yol.length - 1; i++) {
    const a = yol[i], b = yol[i + 1], x = b[0] - a[0], y = b[1] - a[1], u = x * x + y * y, t = u ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / u)) : 0, q = [a[0] + x * t, a[1] + y * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d <= 3) { l.push([i, q, d]); en = Math.min(en, d); }
  }
  const s = l.find((k) => k[2] <= en + 0.2); return s ? { i: s[0], p: s[1] } : null;
}
export class Iz {
  kontur = -1; #yer = null;
  constructor(P, metin, kayma = [0, 0]) { this.P = P; this.kayma = kayma; this.sure = estimateTimes(P, metin); this.yollar = P.contours.map((k) => kesimYolu(P, k).map(([x, y]) => [x - kayma[0], y - kayma[1]])); }
  // wpos: iş konumu, yuzde: SD yüzdesi (kart biraz ilerisini okur), altZ: bunun altı kesim yüksekliği sayılır
  ornek(wpos, yuzde, altZ) {
    if (!wpos || !Number.isFinite(wpos[0])) return;
    if (Number.isFinite(yuzde)) { const b = (yuzde / 100) * this.sure.bytes, s = this.sure.ends.findIndex((e) => e > b), satir = s < 0 ? this.P.lines.length : s, t = this.P.contours.filter((k) => k.torchOnLine <= satir).length - 1; if (t > this.kontur + 1) { this.kontur = t - 1; this.#yer = null; } }
    if (!(wpos[2] <= altZ)) return;
    const p = [wpos[0] - this.kayma[0], wpos[1] - this.kayma[1]], s = this.yollar[this.kontur + 1]?.[0];
    if (s && Math.hypot(p[0] - s[0], p[1] - s[1]) < 2) { this.kontur++; this.#yer = { i: 0, p: s }; }
    if (this.kontur >= 0) this.#yer = ilerle(this.yollar[this.kontur], p, this.#yer?.i ?? 0) ?? this.#yer;
  }
  kesilen(bitti = 0) { const n = bitti > this.yollar.length ? this.yollar.length : Math.max(0, this.kontur), y = this.#yer; return { tam: [...Array(n).keys()], yarim: y && this.kontur >= 0 ? [...this.yollar[this.kontur].slice(0, y.i + 1), y.p] : [] }; }
}
