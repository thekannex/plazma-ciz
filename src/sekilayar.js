// Bir kesim çizgisine özel ayarlar ve giriş noktası. Şeklin kendisinde durur (s.oz[konturNo]): taşıma, çevirme, kopyalama ile birlikte gider.
// oz[no] = { sac: reçete id, d: { hiz, leadin, ... }, giris: [yer, n], sil: true (bu çizgi kesilmez) }. yer: noktalar üzerinde kesirli sıra, n: o günkü nokta sayısı.
import { AYAR_ALANLARI, etkin, kesimOku } from './kesimayar.js';
import { uzak, kutu, icinde, parcaUzak } from './geo/sekil.js';

export const SEKIL_K = ['hiz', 'kesimZ', 'kerf', 'delmeZ', 'delmeSn', 'girisTur', 'leadin', 'bindirme', 'yon'];
export const SEKIL_ALANLARI = AYAR_ALANLARI.filter((f) => SEKIL_K.includes(f.k));

export function ozOku(oz) {
  const kotu = () => { throw new Error('Çizim dosyası bozuk'); };
  if (oz === undefined) return;
  if (!oz || typeof oz !== 'object' || Array.isArray(oz)) kotu();
  for (const [k, o] of Object.entries(oz)) {
    if (!/^\d+$/.test(k) || !o || typeof o !== 'object') kotu();
    if (o.sil !== undefined && o.sil !== true) kotu();
    if (o.d !== undefined) { kesimOku(o.d); if (Object.keys(o.d).some((a) => !SEKIL_K.includes(a))) kotu(); }
    if (o.giris !== undefined && !(Array.isArray(o.giris) && o.giris.length === 2 && o.giris.every(Number.isFinite) && o.giris[1] >= 3 && o.giris[0] >= 0 && o.giris[0] <= o.giris[1])) kotu();
  }
}
// Başka sac için yazılmış değerler kullanılmaz (4 mm'nin hızı 10 mm'ye taşınmasın); giriş noktası hep geçerlidir
export function ozel(s, no, sac) { const o = s?.oz?.[no]; return { d: o?.d && o.sac === sac ? o.d : {}, giris: o?.giris ?? null, oto: !!o?.oto, ...(o?.sil ? { sil: true } : {}) }; }
export const silik = (s, no) => !!s?.oz?.[no]?.sil;
// Çizgi sayısı ya da yazı değişince sıra kayar: silme işareti yanlış çizgiye geçmesin diye kaldırılır, hepsi yeniden kesilir
export function silmeyiKaldir(s) { if (!Object.values(s.oz ?? {}).some((o) => o.sil)) return s; const oz = Object.fromEntries(Object.entries(s.oz).map(([k, { sil: _, ...o }]) => [k, o]).filter(([, o]) => Object.keys(o).length)), { oz: _, ...q } = s; return Object.keys(oz).length ? { ...q, oz } : q; }
// oto: yerleştirmenin sabitlediği giriş; kullanıcı seçimi sayılmaz (yalnız saca konmuş kopyalarda bulunur)
export function ozYaz(s, no, { d, giris, sil }, sac) {
  const oz = { ...s.oz }, y = {}; if (d && Object.keys(d).length) { y.sac = sac; y.d = d; } if (giris) y.giris = giris; if (sil) y.sil = true;
  if (Object.keys(y).length) oz[no] = y; else delete oz[no];
  const { oz: _, ...r } = s; return Object.keys(oz).length ? { ...r, oz } : r;
}
// Şekle özel değerler toplu ayarların üstüne biner. Elle hız yazıldıysa küçük delik yavaşlatması uygulanmaz: yazılan hız geçerlidir
export function sekilEtkin(recete, ayar, d) {
  if (!Object.keys(d).length) return { recete, ayar, hata: null };
  const e = etkin(recete, ayar, d); return 'hiz' in d ? { ...e, ayar: { ...e.ayar, delikHizi: 100 } } : e;
}

// ---- giriş noktası ----
export function girisNokta(pts, [yer, n]) {
  const N = pts.length, u = (N === n ? yer : (yer / n) * N) % N, i = Math.floor(u), t = u - i, a = pts[i], b = pts[(i + 1) % N];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
// Köşeler (15°'den çok dönen) ve düz kenarların ortası: giriş buralara yapışır
export function girisDuraklari(pts) {
  const n = pts.length, o = [];
  const kose = pts.map((b, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 0.26; });
  pts.forEach((p, i) => { if (kose[i]) o.push({ yer: i, p }); const q = pts[(i + 1) % n]; if (kose[i] && kose[(i + 1) % n] && uzak(p, q) > 4) o.push({ yer: i + 0.5, p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }); });
  return o;
}
// Verilen noktaya en yakın yer. yapis: durak yakalama uzaklığı (mm)
export function girisYeri(pts, p, yapis = 0) {
  const n = pts.length; let e = null, bd = Infinity;
  for (const d of yapis > 0 ? girisDuraklari(pts) : []) { const u = uzak(d.p, p); if (u <= yapis && u < bd) { bd = u; e = { giris: [d.yer, n], p: d.p, uzak: u }; } }
  if (e) return e;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))), q = [a[0] + x * t, a[1] + y * t], u = uzak(p, q);
    if (u < bd) { bd = u; e = { giris: [i + t, n], p: q, uzak: u }; }
  }
  return e;
}

// Girişin tamamen hurdada kaldığı bir yer arar: kendi çizgisinin hurda tarafında, başka hiçbir çizgiye değmeyen ve hiçbir parçaya girmeyen ilk aday.
// ogeler: bütün konturlar, i: aranan. Yerleştirmede komşuya değen girişler de böyle taşınır.
export function hurdadaGiris(ogeler, i, { leadin, kerf }) {
  const K = ogeler[i].kontur.pts, n = K.length, r = leadin + kerf / 2, pay = kerf / 2 + 0.3, b = kutu([ogeler[i].kontur]), d = 2 * r + pay;
  const komsu = ogeler.filter((o, j) => { if (j === i) return false; const k = kutu([o.kontur]); return k[0] <= b[2] + d && k[2] >= b[0] - d && k[1] <= b[3] + d && k[3] >= b[1] - d; }).map((o) => o.kontur.pts);
  const malzeme = (p) => { let t = icinde(p, K) ? 1 : 0; for (const k of komsu) if (icinde(p, k)) t++; return t % 2 === 1; };
  const temiz = (p) => !malzeme(p) && komsu.every((k) => k.every((a, j) => parcaUzak(p, a, k[(j + 1) % k.length]) > pay));
  const top = [0]; for (let j = 0; j < n; j++) top.push(top[j] + uzak(K[j], K[(j + 1) % n]));
  const ara = Array.from({ length: 24 }, (_, m) => { const s = (top[n] * (m + 0.5)) / 24; let j = 0; while (j < n - 1 && top[j + 1] < s) j++; return j + (s - top[j]) / (top[j + 1] - top[j] || 1); });
  for (const yer of [...girisDuraklari(K).map((q) => q.yer), ...ara]) {
    const j = Math.floor(yer) % n, a = K[j], q = K[(j + 1) % n], l = uzak(a, q); if (l < 1e-6) continue;
    const u = [(q[0] - a[0]) / l, (q[1] - a[1]) / l], p = girisNokta(K, [yer, n]);
    for (const y of [1, -1]) {
      const v = [-u[1] * y, u[0] * y]; if (malzeme([p[0] + v[0] * 0.05 + u[0] * 0.02, p[1] + v[1] * 0.05 + u[1] * 0.02])) continue;
      const ok = [0.4, 0.7, 1, 1.3].every((m) => [-1.2, -0.6, 0, 0.6, 1.2].every((k) => temiz([p[0] + v[0] * r * m + u[0] * r * k, p[1] + v[1] * r * m + u[1] * r * k])));
      if (ok) return { giris: [yer, n], p };
    }
  }
  return null;
}
