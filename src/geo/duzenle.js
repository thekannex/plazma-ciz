// Kırpma, köşe yuvarlama, çevirme, aynalama
import { konturlar, noktaIsle, uzak, parcaUzak, yayNoktalari, kutu } from './sekil.js';

// Kesişen iki doğru parçasının a→b üzerindeki yeri (0..1) ya da null
function kesisim(a, b, c, d) {
  const x = b[0] - a[0], y = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], n = x * v - y * u;
  if (Math.abs(n) < 1e-12) return null;
  const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / n, s = ((c[0] - a[0]) * y - (c[1] - a[1]) * x) / n;
  const e = 1e-7 / (Math.hypot(x, y) || 1), f = 1e-7 / (Math.hypot(u, v) || 1);
  return t >= -e && t <= 1 + e && s >= -f && s <= 1 + f ? Math.max(0, Math.min(1, t)) : null;
}

// Tıklanan parça: { sekilNo, konturNo, kalan: Kontur[], silinen: Nokta[] } ya da null
export function kirpBul(sekiller, nokta, tol = Infinity) {
  const hepsi = sekiller.flatMap((s, si) => konturlar(s).map((k, ki) => ({ k, si, ki })));
  let h = null, bd = tol;
  for (const q of hepsi) for (let n = q.k.pts.length, i = q.k.closed ? 0 : 1; i < n; i++) {
    const a = q.k.pts[(i || n) - 1], b = q.k.pts[i], d = parcaUzak(nokta, a, b);
    if (d < bd) { bd = d; h = { ...q, a, b, i }; }
  }
  if (!h) return null;
  const p = h.k.pts, n = p.length, kenarlar = h.k.closed ? n : n - 1;
  const bas = [0]; for (let i = 0; i < kenarlar; i++) bas.push(bas[i] + uzak(p[i], p[(i + 1) % n]));
  const L = bas[kenarlar], kes = [];
  hepsi.forEach((q) => {
    const oz = q.si === h.si && q.ki === h.ki, r = q.k.pts, m = r.length;
    for (let j = q.k.closed ? 0 : 1; j < m; j++) {
      const c = r[(j || m) - 1], d = r[j];
      for (let i = 0; i < kenarlar; i++) {
        if (oz) { const e = (j || m) - 1, f = Math.abs(e - i); if (f <= 1 || f === kenarlar - 1) continue; }
        const t = kesisim(p[i], p[(i + 1) % n], c, d);
        if (t !== null) kes.push(bas[i] + t * (bas[i + 1] - bas[i]));
      }
    }
  });
  const e = (h.i || n) - 1, x = h.b[0] - h.a[0], y = h.b[1] - h.a[1];
  const yer = bas[e] + Math.max(0, Math.min(1, ((nokta[0] - h.a[0]) * x + (nokta[1] - h.a[1]) * y) / (x * x + y * y || 1))) * (bas[e + 1] - bas[e]);
  let k = [...new Set(kes)].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > 1e-6);
  if (h.k.closed && k.length > 1 && k[0] + L - k[k.length - 1] < 1e-6) k = k.slice(1);
  const nk = (s) => { s = Math.max(0, Math.min(L, s)); let i = 0; while (i < kenarlar - 1 && bas[i + 1] < s) i++; const t = (s - bas[i]) / (bas[i + 1] - bas[i] || 1), a = p[i], b = p[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const dilim = (s, u) => { const o = [nk(s)]; for (let i = 0; i <= kenarlar; i++) if (bas[i] > s + 1e-7 && bas[i] < u - 1e-7) o.push(p[i % n]); o.push(nk(u)); return o; };
  const ac = (...l) => l.filter((o) => o && o.length > 1).map((pts) => ({ pts, closed: false }));
  let kalan, silinen;
  if (h.k.closed) {
    if (k.length < 2) return { sekilNo: h.si, konturNo: h.ki, kalan: [], silinen: [...p, p[0]] };
    let j = k.findIndex((v) => v > yer); const son = j < 0 || j === 0;
    const s = son ? k[k.length - 1] : k[j - 1], u = son ? k[0] : k[j];
    if (son) { kalan = ac(dilim(u, s)); silinen = [...dilim(s, L), ...dilim(0, u).slice(1)]; } else { kalan = ac([...dilim(u, L), ...dilim(0, s).slice(1)]); silinen = dilim(s, u); }
  } else {
    const ic = k.filter((v) => v > 1e-6 && v < L - 1e-6), s = [...ic].reverse().find((v) => v <= yer) ?? 0, u = ic.find((v) => v > yer) ?? L;
    kalan = ac(s > 1e-6 ? dilim(0, s) : null, u < L - 1e-6 ? dilim(u, L) : null); silinen = dilim(s, u);
  }
  return { sekilNo: h.si, konturNo: h.ki, kalan, silinen };
}

export function kirp(sekiller, nokta, tol) {
  const r = kirpBul(sekiller, nokta, tol);
  if (!r) return sekiller;
  let id = Math.max(0, ...sekiller.map((s) => s.id ?? 0));
  const s = sekiller[r.sekilNo], diger = konturlar(s).filter((_, i) => i !== r.konturNo), yeni = [];
  if (diger.length) yeni.push({ type: 'import', id: s.id, cs: diger });
  r.kalan.forEach((k) => yeni.push({ type: 'path', id: yeni.length ? ++id : s.id, pts: k.pts, closed: false }));
  return [...sekiller.slice(0, r.sekilNo), ...yeni, ...sekiller.slice(r.sekilNo + 1)];
}

export class DuzenlemeHatasi extends Error {}

export function yuvarla(k, no, r) {
  const n = k.pts.length;
  if (!k.closed && (no <= 0 || no >= n - 1)) throw new DuzenlemeHatasi('Bu uçta yuvarlanacak köşe yok');
  if (!(r > 0)) throw new DuzenlemeHatasi('Yarıçap sıfırdan büyük olmalı');
  const b = k.pts[no], a = k.pts[(no + n - 1) % n], c = k.pts[(no + 1) % n], la = uzak(a, b), lc = uzak(c, b);
  const u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
  const aci = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
  if (Math.PI - aci < 0.02) throw new DuzenlemeHatasi('Burada köşe yok, çizgi düz');
  const t = r / Math.tan(aci / 2);
  if (!(t <= Math.min(la, lc) + 1e-9)) throw new DuzenlemeHatasi('Bu yarıçap kenara sığmıyor, en çok ' + (Math.floor(Math.min(la, lc) * Math.tan(aci / 2) * 100) / 100));
  const p = [b[0] + u[0] * t, b[1] + u[1] * t], q = [b[0] + v[0] * t, b[1] + v[1] * t], w = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...w), h = r / Math.sin(aci / 2);
  const m = [b[0] + (w[0] / l) * h, b[1] + (w[1] / l) * h], a0 = Math.atan2(p[1] - m[1], p[0] - m[0]);
  let d = Math.atan2(q[1] - m[1], q[0] - m[0]) - a0;
  while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  const y = yayNoktalari(m[0], m[1], r, a0, a0 + d); y[0] = p; y[y.length - 1] = q;
  const pts = [...k.pts.slice(0, no), ...y, ...k.pts.slice(no + 1)];
  return { pts: pts.filter((z, i) => (i ? uzak(z, pts[i - 1]) > 1e-9 : !k.closed || uzak(z, pts[pts.length - 1]) > 1e-9)), closed: k.closed };
}

export function cevir(s, derece, [mx, my]) {
  const a = (derece * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a), f = ([x, y]) => [mx + (x - mx) * c - (y - my) * k, my + (x - mx) * k + (y - my) * c];
  const n = noktaIsle(s, f);
  if (n) return n;
  const [x, y] = f([s.x, s.y]);
  return { ...s, x, y, aci: ((((s.aci || 0) + derece) % 360) + 360) % 360 };
}

// eksen 'x': sağ-sol yer değiştirir; 'y': üst-alt
export function aynala(s, eksen, [mx, my]) {
  const f = ([x, y]) => (eksen === 'x' ? [2 * mx - x, y] : [x, 2 * my - y]), n = noktaIsle(s, f);
  if (n) return n;
  const [x, y] = f([s.x, s.y]), aci = eksen === 'x' ? -(s.aci || 0) : 180 - (s.aci || 0);
  return { ...s, x, y, aci: ((aci % 360) + 360) % 360, ayna: !s.ayna };
}

export const merkez = (sekiller) => { const b = kutu(sekiller.flatMap(konturlar)); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };

// ---- Boyutlandırma ----
const DIK = ['rect', 'plaka', 'berkitme', 'kosebent'], DAIRE = ['circle', 'flans', 'arc'];
const OLCEK = { rect: ['w', 'h', 'r'], circle: ['d'], arc: ['r'], text: ['h'], flans: ['D', 'd', 'hd', 'pcd'], plaka: ['w', 'h', 'r', 'hd', 'off'], berkitme: ['w', 'h', 'c'], kosebent: ['w', 'h', 't'] };
const dik = (a) => Math.abs(a / 90 - Math.round(a / 90)) < 1e-6, kanalAci = (s) => (Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) * 180) / Math.PI;
export const OVAL = (s) => DAIRE.includes(s.type) && !!s.oran;
// Ekran eksenlerinde en ve boy ayrı ayrı değişebilir mi: eğik duran parça yamulmasın
export const serbestMi = (s) => s.type === 'path' || s.type === 'import' || dik(s.type === 'slot' ? kanalAci(s) : s.type === 'circle' && !s.oran ? 0 : s.aci || 0);
// Oranı başta korunanlar: daire daire, DXF'in delikleri yuvarlak, yazı düzgün kalsın
export const oranKorunur = (s) => !(s.type === 'path' || s.type === 'slot' || DIK.includes(s.type));

// Kanalın ölçüsü: en, yataya yakın yöndeki ölçüdür. u: en yönü
function kanal(s) {
  const l = uzak(s.a, s.b), y = l < 1e-9 ? [1, 0] : [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l], yatik = Math.abs(y[0]) >= Math.abs(y[1]) - 1e-9;
  return { m: [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], u: yatik ? y : [y[1], -y[0]], en: yatik ? l + s.w : s.w, boy: yatik ? s.w : l + s.w };
}
// Seçim kutusu, tam ölçüyle: kanalın yuvarlak ucundaki çizim payı (0,02 mm) boyutlandırmaya karışmasın
export function tamKutu(l) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of l) {
    let k; if (s.type === 'slot') { const r = s.w / 2; k = [Math.min(s.a[0], s.b[0]) - r, Math.min(s.a[1], s.b[1]) - r, Math.max(s.a[0], s.b[0]) + r, Math.max(s.a[1], s.b[1]) + r]; } else k = kutu(konturlar(s));
    b[0] = Math.min(b[0], k[0]); b[1] = Math.min(b[1], k[1]); b[2] = Math.max(b[2], k[2]); b[3] = Math.max(b[3], k[3]);
  }
  return b;
}
function kanalYap(s, m, u, en, boy) {
  const yatik = en >= boy, w = Math.min(en, boy), y = yatik ? u : [-u[1], u[0]], g = Math.max(Math.abs(en - boy), 0.002) / 2; // tam yuvarlakta da iki uç ayrı kalır, yön kaybolmaz
  return { ...s, a: [m[0] - y[0] * g, m[1] - y[1] * g], b: [m[0] + y[0] * g, m[1] + y[1] * g], w };
}
// Şeklin kendi eksenlerinde [en, boy]; hazır parçada açıdan önceki ölçü
export function enBoy(s) {
  if (DIK.includes(s.type)) return [s.w, s.h];
  if (s.type === 'circle') return [s.d, s.d * (s.oran ?? 1)]; if (s.type === 'flans') return [s.D, s.D * (s.oran ?? 1)];
  if (s.type === 'slot') { const k = kanal(s); return [k.en, k.boy]; }
  const b = kutu(konturlar('x' in s ? { ...s, x: 0, y: 0, aci: 0, ayna: false } : s)); return [b[2] - b[0], b[3] - b[1]];
}
// Döndürülmüş tam dairenin açısı görünmez; ovale dönerken yan yatmasın. Giriş noktası yerinde kalır
function duzCevir(s) {
  if (s.type !== 'circle' || s.oran || !(s.aci || s.ayna)) return s;
  const t = (s.aci || 0) / 360, o = { ...s, aci: 0, ayna: false };
  if (s.oz) o.oz = Object.fromEntries(Object.entries(s.oz).map(([k, v]) => [k, v.giris ? { ...v, giris: [((((s.ayna ? t + 0.5 - v.giris[0] / v.giris[1] : t + v.giris[0] / v.giris[1]) % 1) + 1) % 1) * v.giris[1], v.giris[1]] } : v]));
  return o;
}
// Kendi eksenlerinde en × kx, boy × ky; dayanak (x, y) yerinde. Eşitse her ölçü birlikte büyür
function esnet(s, kx, ky) {
  const o = { ...s }, r = ky / kx;
  if (Math.abs(kx - ky) <= 1e-9) { for (const k of OLCEK[s.type]) if (typeof s[k] === 'number') o[k] = s[k] * kx; return o; }
  if (DIK.includes(s.type)) return { ...o, w: s.w * kx, h: s.h * ky };
  let oran = (s.oran ?? 1) * (s.type === 'text' ? 1 / r : r); if (Math.abs(oran - 1) < 1e-6) oran = 1;
  if (s.type === 'text') o.h = s.h * ky; else if (s.type === 'arc') o.r = s.r * kx; else for (const k of ['d', 'D', 'pcd']) if (typeof s[k] === 'number') o[k] = s[k] * kx;
  if (oran === 1) delete o.oran; else o.oran = oran; return o;
}
// Ekran eksenlerinde, tutamakla. c: yerinde duran nokta; sx, sy > 0
export function olcekle(s, sx, sy, c) {
  const f = (p) => [c[0] + (p[0] - c[0]) * sx, c[1] + (p[1] - c[1]) * sy], ayni = Math.abs(sx - sy) <= 1e-9;
  if (s.type === 'path') return { ...s, pts: s.pts.map(f) };
  if (s.type === 'import') return { ...s, cs: s.cs.map((k) => ({ ...k, pts: k.pts.map(f) })) };
  if (s.type === 'slot') { if (ayni) return { ...s, a: f(s.a), b: f(s.b), w: s.w * sx }; const k = kanal(s); return kanalYap(s, f(k.m), k.u, k.en * sx, k.boy * sy); }
  if (!ayni) s = duzCevir(s);
  const yan = Math.round((s.aci || 0) / 90) % 2 !== 0, [x, y] = f([s.x, s.y]);
  return { ...(yan ? esnet(s, sy, sx) : esnet(s, sx, sy)), x, y };
}
// Yazılan ölçü. eksen 0: en, 1: boy; koru: öteki ölçü aynı oranda değişir. Daire ve kanal ortasından, ötekiler sol alttan büyür
export function boyutla(s, eksen, v, koru) {
  const m = enBoy(s); if (!(m[eksen] > 1e-9)) return s;
  const k = v / m[eksen], kx = eksen === 0 || koru ? k : 1, ky = eksen === 1 || koru ? k : 1; let o;
  if (s.type === 'path' || s.type === 'import') { const b = kutu(konturlar(s)); return olcekle(s, kx, ky, [b[0], b[1]]); }
  if (s.type === 'slot') { const n = kanal(s); o = koru ? olcekle(s, k, k, n.m) : kanalYap(s, n.m, n.u, n.en * kx, n.boy * ky); } else o = esnet(koru ? s : duzCevir(s), kx, ky);
  for (const a of ['w', 'h', 'r', 'd', 'D', 'hd', 'pcd', 'off', 'c', 't']) if (typeof o[a] === 'number') o[a] = Math.round(o[a] * 1e9) / 1e9;
  return o;
}
