// Şekilleri kesim konturlarına ayırır: delik / dış kenar, açık çizgi, çakışma; boşluk kapatma.
import { konturlar, kutu, alan, boy, icinde, uzak, parcaUzak } from './sekil.js';

// Bütün noktalar tek doğru üstünde mi (alanı olmayan kapalı çizgi). Net alana bakılmaz: sekizin alanı da sıfırdır.
function duzMu(p) {
  let u = p[0];
  for (const q of p) if (uzak(p[0], q) > uzak(p[0], u)) u = q;
  const l = uzak(p[0], u);
  return l < 1e-6 || p.every((q) => Math.abs(yan(p[0], u, q)) / l < 1e-6);
}

// Üst üste binen ardışık noktaları atar
export function temizle(c) {
  const o = [];
  for (const p of c.pts) if (!o.length || uzak(o[o.length - 1], p) > 1e-6) o.push(p);
  if (c.closed) while (o.length > 1 && uzak(o[0], o[o.length - 1]) <= 1e-6) o.pop();
  return { pts: o, closed: c.closed };
}

const yan = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function parcaParca(a, b, c, d) {
  const s1 = yan(a, b, c), s2 = yan(a, b, d), s3 = yan(c, d, a), s4 = yan(c, d, b);
  if (((s1 > 0 && s2 < 0) || (s1 < 0 && s2 > 0)) && ((s3 > 0 && s4 < 0) || (s3 < 0 && s4 > 0))) return 0;
  return Math.min(parcaUzak(a, c, d), parcaUzak(b, c, d), parcaUzak(c, a, b), parcaUzak(d, a, b));
}

// Bütün konturların kenarları bir ızgaraya dizilir; yalnızca aynı hücredekiler karşılaştırılır.
function izgara(ks, pay) {
  const kenar = [];
  let top = 0;
  ks.forEach((k, ki) => {
    const n = k.pts.length;
    for (let i = k.closed ? 0 : 1; i < n; i++) {
      const a = k.pts[(i || n) - 1], b = k.pts[i];
      kenar.push([a, b, ki, i, n]);
      top += uzak(a, b);
    }
  });
  const h = Math.max((2 * top) / Math.max(1, kenar.length), pay * 2, 0.5);
  const g = new Map();
  kenar.forEach(([a, b], e) => {
    const x0 = Math.floor((Math.min(a[0], b[0]) - pay) / h), x1 = Math.floor((Math.max(a[0], b[0]) + pay) / h);
    const y0 = Math.floor((Math.min(a[1], b[1]) - pay) / h), y1 = Math.floor((Math.max(a[1], b[1]) + pay) / h);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      // uzun eğik kenar: gerçekten geçmediği hücreleri atla
      if ((x1 - x0) * (y1 - y0) > 4 && parcaUzak([(x + 0.5) * h, (y + 0.5) * h], a, b) > h * 0.7072 + pay) continue;
      const k = x + ',' + y, l = g.get(k);
      if (l) l.push(e); else g.set(k, [e]);
    }
  });
  return { kenar, g, h };
}

// Birbirine `mesafe`den yakın farklı kontur çiftleri: ['i,j', ...] (i < j)
export function yakinCiftler(ks, mesafe) {
  const { kenar, g } = izgara(ks, mesafe), cift = new Set();
  for (const l of g.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const A = kenar[l[i]], B = kenar[l[j]];
    if (A[2] === B[2]) continue;
    const k = Math.min(A[2], B[2]) + ',' + Math.max(A[2], B[2]);
    if (!cift.has(k) && parcaParca(A[0], A[1], B[0], B[1]) <= mesafe) cift.add(k);
  }
  return cift;
}

// Kesim yolunun hiç yanaşmadığı (kerften uzak kaldığı) kontur bölümleri. Keskin köşede kalan doğal yuvarlaklık sayılmaz.
// ogeler: [{kontur, delik, kerf?}] → açık çizgiler
export function kesilmeyenler(ogeler, yollar, genel) {
  const { kenar, g, h } = izgara(yollar.map((pts) => ({ pts, closed: false })), Math.max(genel, ...ogeler.map((o) => o.kerf ?? 0))), cikti = [];
  const yakin = (p, kerf) => (g.get(Math.floor(p[0] / h) + ',' + Math.floor(p[1] / h)) ?? []).some((e) => parcaUzak(p, kenar[e][0], kenar[e][1]) <= kerf);
  for (const { kontur: { pts }, delik, kerf = genel } of ogeler) {
    const n = pts.length, yon = pts.reduce((t, p, i) => { const q = pts[(i + 1) % n]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    let koseler = null;
    const kose = (p) => {
      koseler ??= pts.flatMap((v, i) => {
        const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = [v[0] - a[0], v[1] - a[1]], w = [b[0] - v[0], b[1] - v[1]];
        const don = Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]) * yon * (delik ? 1 : -1); // hurda tarafındaki açı = π − don
        return don > 0.05 ? [[v, kerf / 2 / Math.tan((Math.PI - don) / 2) + kerf / 2]] : [];
      });
      return koseler.some(([v, r]) => uzak(p, v) <= r);
    };
    let c = null;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], m = Math.max(1, Math.ceil(uzak(a, b) / kerf));
      for (let k = 0; k < m; k++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m];
        if (yakin(p, kerf) || kose(p)) c = null; else { if (!c) cikti.push((c = { pts: [], closed: false })); c.pts.push(p); }
      }
    }
  }
  return cikti;
}

// Kendini kesen ya da kendi üstüne katlanan kontur
function kendiniKesenler(ks) {
  const { kenar, g } = izgara(ks, 1e-6), kotu = new Set();
  ks.forEach((k, ki) => {
    const n = k.pts.length;
    for (let i = 0; i < n; i++) {
      const a = k.pts[(i + n - 1) % n], b = k.pts[i], c = k.pts[(i + 1) % n];
      const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
      if (u[0] * v[0] + u[1] * v[1] > 0 && Math.abs(u[0] * v[1] - u[1] * v[0]) < 1e-6 * Math.hypot(...u) * Math.hypot(...v)) kotu.add(ki);
    }
  });
  for (const l of g.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const A = kenar[l[i]], B = kenar[l[j]];
    if (A[2] !== B[2] || kotu.has(A[2])) continue;
    const f = Math.abs(A[3] - B[3]);
    if (f <= 1 || f === A[4] - 1) continue; // komşu kenarlar
    if (parcaParca(A[0], A[1], B[0], B[1]) <= 1e-7) kotu.add(A[2]);
  }
  return kotu;
}

export function coz(sekiller) {
  const acik = [], cop = [], ks = [];
  for (const s of sekiller) konturlar(s).forEach((k, konturNo) => {
    const t = temizle(k), o = { kontur: t, sekilId: s.id, konturNo };
    if (!t.closed) acik.push(o); else if (t.pts.length > 2 && !duzMu(t.pts)) ks.push(o); else cop.push(o);
  });
  const dizi = ks.map((o) => o.kontur), kutular = dizi.map((k) => kutu([k])), alanlar = dizi.map((k) => alan(k.pts));
  const cakisan = new Set(kendiniKesenler(dizi));
  for (const c of yakinCiftler(dizi, 1e-4)) c.split(',').forEach((i) => cakisan.add(Number(i)));
  ks.forEach((o, i) => {
    const p = o.kontur.pts[0];
    let d = 0, ust = -1;
    for (let j = 0; j < ks.length; j++) {
      const b = kutular[j];
      if (i === j || alanlar[j] <= alanlar[i] || p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) continue;
      if (icinde(p, dizi[j].pts)) { d++; if (ust < 0 || alanlar[j] < alanlar[ust]) ust = j; }
    }
    o.derinlik = d;
    o.ust = ust < 0 ? null : ks[ust]; // onu en yakından saran kontur
  });
  return {
    delikler: ks.filter((o) => o.derinlik % 2 === 1), dislar: ks.filter((o) => o.derinlik % 2 === 0),
    acik: [...acik, ...cop], cakisan: [...cakisan].map((i) => ks[i]),
  };
}

// Açık çizgileri uç uca ekler: her uç, `tol` içindeki EN YAKIN uca bağlanır.
// Dönen her öğe: { pts, closed, kaynak: [girdi sırası] }
export function birlestir(cizgiler, tol) {
  const h = Math.max(tol, 1e-3), g = new Map(), bos = new Set();
  const an = (p) => [Math.floor(p[0] / h), Math.floor(p[1] / h)];
  cizgiler.forEach((c, i) => {
    if (c.length < 2) return;
    bos.add(i);
    [0, 1].forEach((u) => { const [x, y] = an(u ? c[c.length - 1] : c[0]), k = x + ',' + y; if (!g.has(k)) g.set(k, []); g.get(k).push([i, u]); });
  });
  const enYakin = (p) => {
    const [x, y] = an(p);
    let b = null, bd = tol;
    for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const [n, u] of g.get(i + ',' + j) ?? []) {
      if (!bos.has(n)) continue;
      const c = cizgiler[n], d = uzak(p, u ? c[c.length - 1] : c[0]);
      if (d < bd || (d === bd && !b)) { bd = d; b = { n, u, d }; }
    }
    return b;
  };
  const ekle = (a, b) => { for (let i = uzak(a[a.length - 1], b[0]) < 1e-6 ? 1 : 0; i < b.length; i++) a.push(b[i]); return a; };
  const o = [];
  for (let i = 0; i < cizgiler.length; i++) {
    if (!bos.delete(i)) continue;
    let c = cizgiler[i].slice();
    const kaynak = [i];
    let kapali = false;
    for (;;) {
      const kd = c.length > 2 && boy({ pts: c }) > 3 * tol ? uzak(c[0], c[c.length - 1]) : Infinity;
      const s = enYakin(c[c.length - 1]), b = enYakin(c[0]);
      const e = Math.min(s?.d ?? Infinity, b?.d ?? Infinity);
      if (kd <= tol && kd <= e) { kapali = true; break; }
      if (e === Infinity) break;
      const sona = (s?.d ?? Infinity) <= (b?.d ?? Infinity), t = sona ? s : b;
      bos.delete(t.n); kaynak.push(t.n);
      const q = cizgiler[t.n].slice();
      if (sona) c = ekle(c, t.u ? q.reverse() : q); else c = ekle(t.u ? q : q.reverse(), c);
    }
    if (kapali && uzak(c[0], c[c.length - 1]) < 1e-6) c.pop();
    o.push({ pts: c, closed: kapali, kaynak });
  }
  return o;
}

export function bosluklariKapat(sekiller, tol = 1) {
  const acik = [];
  sekiller.forEach((s, si) => konturlar(s).forEach((k, ki) => { if (!k.closed) acik.push({ si, ki, pts: k.pts }); }));
  const sonuc = birlestir(acik.map((a) => a.pts), tol).filter((r) => r.closed);
  if (!sonuc.length) return { sekiller, sayi: 0 };
  const sil = new Set(), kapa = new Map(), yeni = [];
  let id = Math.max(0, ...sekiller.map((s) => s.id));
  for (const r of sonuc) {
    if (r.kaynak.length === 1) { const a = acik[r.kaynak[0]]; kapa.set(a.si + ',' + a.ki, r.pts); } else {
      r.kaynak.forEach((n) => sil.add(acik[n].si + ',' + acik[n].ki));
      yeni.push({ type: 'path', id: ++id, pts: r.pts, closed: true });
    }
  }
  const kalan = [];
  sekiller.forEach((s, si) => {
    const cs = konturlar(s);
    if (!cs.some((_, ki) => sil.has(si + ',' + ki) || kapa.has(si + ',' + ki))) { kalan.push(s); return; }
    const y = cs.map((k, ki) => (kapa.has(si + ',' + ki) ? { pts: kapa.get(si + ',' + ki), closed: true } : k)).filter((_, ki) => !sil.has(si + ',' + ki));
    if (y.length === 1) kalan.push({ type: 'path', id: s.id, pts: y[0].pts, closed: y[0].closed });
    else if (y.length) kalan.push({ type: 'import', id: s.id, cs: y });
  });
  return { sekiller: [...kalan, ...yeni], sayi: sonuc.length };
}
