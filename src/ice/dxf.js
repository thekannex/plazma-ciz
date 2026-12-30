// DXF (metin) → konturlar (mm). Bloklar açılır, kapalı/donmuş katmanlar alınmaz, tanınmayan türler sayılır.
import { TAU, yayNoktalari, uzak } from '../geo/sekil.js';
import { birlestir } from '../geo/analiz.js';
import { egriBol } from './egri.js';

const BIRIM = { 1: ['inch', 25.4], 2: ['inch', 304.8], 4: ['mm', 1], 5: ['mm', 10], 6: ['mm', 1000], 9: ['mil', 0.0254], 14: ['mm', 100] };
const SAYI_KODU = (c) => (c >= 10 && c < 60) || (c >= 140 && c < 150) || (c >= 210 && c < 240);
const DER = Math.PI / 180;

export class DosyaHatasi extends Error {}

function etiketler(metin) {
  if (/^AutoCAD Binary DXF/.test(metin)) throw new DosyaHatasi('Bu DXF ikili (binary) kaydedilmiş. Programdan "ASCII DXF" olarak yeniden kaydet.');
  const L = metin.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/), G = [];
  for (let i = 0; i + 1 < L.length; i += 2) {
    const c = Number(L[i].trim());
    if (!L[i].trim() || !Number.isInteger(c)) {
      if (G.length && L.slice(i).every((x) => !x.trim())) break;
      throw new DosyaHatasi('DXF okunamadı: ' + (i + 1) + '. satır bozuk');
    }
    let v = L[i + 1].trim();
    if (SAYI_KODU(c)) {
      if (/^[+-]?\d*,\d+/.test(v)) throw new DosyaHatasi('Bu DXF\'te sayılar virgüllü (' + v + '). Ondalık ayracı nokta olacak şekilde yeniden kaydet.');
      v = parseFloat(v);
      if (!Number.isFinite(v)) throw new DosyaHatasi('DXF okunamadı: ' + (i + 2) + '. satırda sayı bekleniyordu');
    }
    G.push([c, v]);
  }
  const son = G[G.length - 1];
  if (!G.some(([c, v]) => c === 0 && v === 'SECTION')) throw new DosyaHatasi('Bu dosya DXF değil ya da bozuk');
  if (son[0] !== 0 || (son[1] !== 'EOF' && son[1] !== 'ENDSEC')) throw new DosyaHatasi('Dosya yarım kalmış, sonu yok. Yeniden kaydet ya da yeniden kopyala.');
  return G;
}

const deger = (e, c, d = 0) => { const q = e.g.find((a) => a[0] === c); return q ? q[1] : d; };
const hepsi = (e, c) => e.g.filter((a) => a[0] === c).map((a) => a[1]);

function ayir(G) {
  const r = { birim: null, bloklar: new Map(), varliklar: [], gizli: new Set() };
  let bolum = '', e = null, blok = null;
  const kapat = () => {
    if (!e) return;
    if (bolum === 'TABLES' && e.t === 'LAYER' && ((deger(e, 70) & 1) || Number(deger(e, 62, 7)) < 0)) r.gizli.add(deger(e, 2, ''));
    if (bolum === 'BLOCKS') {
      if (e.t === 'BLOCK') { blok = { x: deger(e, 10), y: deger(e, 20), v: [] }; r.bloklar.set(deger(e, 2, ''), blok); } else if (e.t === 'ENDBLK') blok = null; else blok?.v.push(e);
    } else if (bolum === 'ENTITIES') r.varliklar.push(e);
    e = null;
  };
  G.forEach(([c, v], i) => {
    if (c === 0) {
      kapat();
      if (v === 'SECTION') bolum = G[i + 1]?.[1] ?? ''; else if (v === 'ENDSEC') bolum = ''; else e = { t: v, g: [] };
    } else if (e) e.g.push([c, v]); else if (bolum === 'HEADER' && c === 9 && v === '$INSUNITS') r.birim = Number(G[i + 1]?.[1]);
  });
  kapat();
  return r;
}

function siskin(a, b, k, olcek) {
  const d = uzak(a, b);
  if (Math.abs(k) < 1e-9 || d < 1e-12) return [a, b];
  const t = 4 * Math.atan(k), r = d / 2 / Math.sin(Math.abs(t) / 2), h = r * Math.cos(Math.abs(t) / 2), s = k > 0 ? 1 : -1;
  const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, x = (a[0] + b[0]) / 2 - uy * h * s, y = (a[1] + b[1]) / 2 + ux * h * s;
  const a0 = Math.atan2(a[1] - y, a[0] - x), o = yayNoktalari(x, y, r, a0, a0 + t, olcek);
  o[0] = a; o[o.length - 1] = b;
  return o;
}

function egri(e, f) {
  const d = Number(deger(e, 71, 3)), K = hepsi(e, 40), X = hepsi(e, 10), Y = hepsi(e, 20), w = hepsi(e, 41), n = X.length;
  if (n <= d || Y.length !== n || K.length < n + d + 1) return null;
  const nokta = (x, k) => {
    const D = [];
    for (let j = 0; j <= d; j++) { const q = j + k - d, a = w.length === n ? w[q] : 1; D.push([X[q] * a, Y[q] * a, a]); }
    for (let r = 1; r <= d; r++) for (let j = d; j >= r; j--) {
      const lo = K[j + k - d], al = (x - lo) / (K[j + 1 + k - r] - lo || 1);
      D[j] = D[j].map((z, i) => (1 - al) * D[j - 1][i] + al * z);
    }
    return f([D[d][0] / D[d][2], D[d][1] / D[d][2]]);
  };
  const o = [];
  for (let k = d; k < n; k++) if (K[k + 1] - K[k] > 1e-12) { const p = egriBol((x) => nokta(x, k), K[k], K[k + 1], 2); o.push(...(o.length ? p.slice(1) : p)); }
  return o.length > 1 ? o : null;
}

export function dxfOku(metin, { birim } = {}) {
  const D = ayir(etiketler(metin)), [ad, dosyaCarpan] = BIRIM[D.birim] ?? ['yok', 1];
  const u = birim === 'inch' ? 25.4 : birim === 'mm' ? 1 : dosyaCarpan;
  const acik = [], kapali = [], atlanan = {};
  const atla = (t) => { atlanan[t] = (atlanan[t] ?? 0) + 1; };

  // f: yerel nokta → mm; olcek: f'in en büyük büyütmesi
  const isle = (liste, f, olcek, yol) => {
    let pl = null;
    const coklu = (v, kap, g) => {
      if (v.length < 2) return;
      let o = [v[0].p];
      for (let i = 0; i < (kap ? v.length : v.length - 1); i++) o = o.concat(siskin(v[i].p, v[(i + 1) % v.length].p, v[i].b, olcek).slice(1));
      if (kap) o.pop();
      o = o.map(g);
      if (kap) kapali.push({ pts: o, closed: true }); else acik.push(o);
    };
    for (const e of liste) {
      const v = (c, d) => deger(e, c, d), t = e.t;
      if (t === 'VERTEX') { if (pl && !(Number(v(70)) & 16)) pl.v.push({ p: [v(10), v(20)], b: v(42) }); continue; }
      if (t === 'SEQEND') { if (pl) coklu(pl.v, pl.k, pl.g); pl = null; continue; }
      pl = null;
      if (Number(v(67)) === 1 || t === 'VIEWPORT') continue; // kâğıt alanı
      if (D.gizli.has(v(8, '')) && t !== 'INSERT') { atla('gizli katman'); continue; }
      if (Number(v(60)) === 1) { atla('görünmez'); continue; }
      const m = v(230, 1) < 0 ? -1 : 1, g = (p) => f([p[0] * m, p[1]]);
      if (t === 'LINE') acik.push([f([v(10), v(20)]), f([v(11), v(21)])]);
      else if (t === 'CIRCLE') kapali.push({ pts: yayNoktalari(v(10), v(20), v(40), 0, TAU, olcek).slice(0, -1).map(g), closed: true });
      else if (t === 'ARC') {
        const a = v(50) * DER; let b = v(51) * DER;
        while (b <= a + 1e-12) b += TAU;
        while (b - a > TAU + 1e-9) b -= TAU;
        acik.push(yayNoktalari(v(10), v(20), v(40), a, b, olcek).map(g));
      } else if (t === 'ELLIPSE') {
        const X = v(11), Y = v(21), k = v(40, 1), a = v(41); let b = v(42, TAU);
        while (b <= a + 1e-12) b += TAU;
        const o = yayNoktalari(0, 0, 1, a, b, olcek * Math.hypot(X, Y)).map(([c, s]) => f([v(10) + X * c - Y * k * m * s, v(20) + Y * c + X * k * m * s]));
        if (Math.abs(b - a - TAU) < 1e-4) { o.pop(); kapali.push({ pts: o, closed: true }); } else acik.push(o);
      } else if (t === 'LWPOLYLINE') {
        const q = [];
        e.g.forEach(([c, x]) => { if (c === 10) q.push({ p: [x, 0], b: 0 }); else if (q.length && c === 20) q[q.length - 1].p[1] = x; else if (q.length && c === 42) q[q.length - 1].b = x; });
        coklu(q, Number(v(70)) & 1, g);
      } else if (t === 'POLYLINE') { if (Number(v(70)) & 80) atla(t); else pl = { v: [], k: Number(v(70)) & 1, g }; } else if (t === 'SPLINE') { const o = egri(e, f); if (o) acik.push(o); else atla(t); } else if (t === 'INSERT') {
        const isim = v(2, ''), b = D.bloklar.get(isim);
        if (!b || yol.includes(isim) || yol.length > 20) { atla(t); continue; }
        if (D.gizli.has(v(8, ''))) { atla('gizli katman'); continue; }
        const sx = v(41, 1) || 1, sy = v(42, 1) || 1, c = Math.cos(v(50) * DER), s = Math.sin(v(50) * DER);
        const sut = Math.max(1, Number(v(70, 1))), sat = Math.max(1, Number(v(71, 1)));
        if (sut * sat > 10000) { atla(t); continue; }
        for (let i = 0; i < sut; i++) for (let j = 0; j < sat; j++) {
          const h = ([x, y]) => { const X = (x - b.x) * sx + i * v(44), Y = (y - b.y) * sy + j * v(45); return g([v(10) + X * c - Y * s, v(20) + X * s + Y * c]); };
          isle(b.v, h, olcek * Math.max(Math.abs(sx), Math.abs(sy)), [...yol, isim]);
        }
      } else if (t !== 'ATTRIB' && t !== 'ATTDEF') atla(t);
    }
  };
  isle(D.varliklar, (p) => [p[0] * u, p[1] * u], u, []);
  const cizgi = acik.filter((c) => c.length > 1 && c.some((p) => uzak(p, c[0]) > 1e-6));
  return { konturlar: [...kapali, ...birlestir(cizgi, 0.05).map((c) => ({ pts: c.pts, closed: c.closed }))], birim: birim ?? ad, atlanan };
}
