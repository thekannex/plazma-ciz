// Bu işe özel kesim ayarları. Sac seçilince reçeteden dolar; elle değişen değer çizimle birlikte saklanır, reçeteye dokunmaz.
import { dogrula } from './recete.js';
import { ayarDogrula } from './ayar.js';

// yer: kalıcı yazılınca nereye gider (sac reçetesi / makine ayarı)
export const AYAR_ALANLARI = [
  { k: 'hiz', ad: 'Kesim hızı', birim: 'mm/dk', grup: 'Kesim', yer: 'sac' },
  { k: 'kesimZ', ad: 'Kesim yüksekliği', birim: 'mm', grup: 'Kesim', yer: 'sac' },
  { k: 'kerf', ad: 'Kerf', birim: 'mm', grup: 'Kesim', yer: 'sac' },
  { k: 'delmeZ', ad: 'Delme yüksekliği', birim: 'mm', grup: 'Delme', yer: 'sac' },
  { k: 'delmeSn', ad: 'Delme süresi', birim: 'sn', grup: 'Delme', yer: 'sac' },
  { k: 'girisTur', ad: 'Giriş', grup: 'Giriş ve çıkış', yer: 'sac', sec: [['arc', 'Yay (teğet)'], ['straight', 'Düz'], ['off', 'Yok (kenarda del)']] },
  { k: 'leadin', ad: 'Giriş boyu', birim: 'mm', grup: 'Giriş ve çıkış', yer: 'sac' },
  { k: 'bindirme', ad: 'Bindirme', birim: 'mm', grup: 'Giriş ve çıkış', yer: 'makine' },
  { k: 'delikHizi', ad: 'Küçük delik hızı', birim: '%', grup: 'Diğer', yer: 'makine' },
  { k: 'yon', ad: 'Kesim yönü', grup: 'Diğer', yer: 'makine', sec: [['std', 'Standart'], ['rev', 'Ters']] },
  { k: 'guvenliZ', ad: 'Güvenli yükseklik', birim: 'mm', grup: 'Diğer', yer: 'makine' },
  { k: 'kafa', ad: 'Kafa ofseti', birim: 'mm', grup: 'Diğer', yer: 'makine' },
  { k: 'probTur', ad: 'Prob', grup: 'Diğer', yer: 'makine', sec: [['tek', 'Tek kademeli'], ['iki', 'İki kademeli']] },
  { k: 'probHizli', ad: 'Hızlı iniş', birim: 'mm/dk', grup: 'Diğer', yer: 'makine' },
  { k: 'probHiz', ad: 'Prob hızı', birim: 'mm/dk', grup: 'Diğer', yer: 'makine' },
];
const ALAN = new Map(AYAR_ALANLARI.map((a) => [a.k, a]));
const KAFA = /^(\s*G10\s*L20\s*P[01]\s*Z\s*)(-?[\d.]+)/im, PROB = /^(\s*(?:G91\s*)?G38\.2\s*Z\s*-?[\d.]+\s*F\s*)([\d.]+)/gim, PROB_HIZLI = 200;
const problar = (s) => [...s.matchAll(PROB)], TUR = [null, 'tek', 'iki'];
const satirSonu = (s, i) => { const e = s.indexOf('\n', i); return e < 0 ? s.length : e; };
// Tek ↔ iki kademe. İkinci ölçüm satırı kendi G91'ini taşır ve ilki kadar iner: noktadan devam yalnız o satırla (yavaş) ölçer
function kademe(s, tur) {
  const [a, b] = problar(s);
  if (tur === 'iki') { const e = satirSonu(s, a.index + a[0].length), z = /Z\s*(-?[\d.]+)/i.exec(a[1])[1], kalk = Math.max(3, Math.ceil(Math.abs(kafaOku({ prob: s }) ?? 0)) + 2); return `${s.slice(0, a.index)}${a[1]}${PROB_HIZLI}${s.slice(a.index + a[0].length, e)}\nG0 Z${kalk}\nG91 G38.2 Z${z} F${a[2]}${s.slice(e)}`; }
  return s.slice(0, a.index) + a[1] + b[2] + s.slice(a.index + a[0].length, satirSonu(s, a.index + a[0].length)) + s.slice(satirSonu(s, b.index + b[0].length));
}
// n. ölçüm satırının hızı
const hizYaz = (s, n, v) => { let i = 0; return s.replace(PROB, (t, b) => (i++ === n ? b + v : t)); };
export const ikiKademe = (t, d) => (d.probTur ?? t.probTur) === 'iki';
// Bu ayar şu an geçerli mi: girişsizde giriş boyu, tek kademede hızlı iniş yok
export const gecerli = (k, t, d) => t[k] !== null && !(k === 'leadin' && (d.girisTur ?? t.girisTur) === 'off') && !(k === 'probHizli' && !ikiKademe(t, d));
export const alanAdi = (f, t, d) => (f.k === 'probHiz' && ikiKademe(t, d) ? 'Yavaş ölçüm' : f.ad);

export const kafaOku = (a) => { const z = KAFA.exec(a?.prob ?? ''); return z ? Number(z[2]) : null; };
export function temel(r, a) {
  const f = problar(a.prob), tur = TUR[f.length] ?? null, z = KAFA.exec(a.prob);
  return { hiz: r.hiz, kesimZ: r.kesimZ, kerf: r.kerf, delmeZ: r.delmeZ, delmeSn: r.delmeSn, leadin: r.leadin, girisTur: r.leadin > 0 ? r.girisTur ?? 'arc' : 'off', bindirme: a.bindirme, delikHizi: a.delikHizi, yon: a.yon ?? 'std', guvenliZ: a.guvenliZ, kafa: z ? Number(z[2]) : null, probTur: tur, probHizli: tur === 'iki' ? Number(f[0][2]) : tur && PROB_HIZLI, probHiz: tur && Number(f.at(-1)[2]) };
}
// Çizim dosyasından gelen ayarlar: bilinen alan, sayı ya da listedeki seçenek
export function kesimOku(v) {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('Çizim dosyası bozuk');
  for (const [k, d] of Object.entries(v)) { const a = ALAN.get(k); if (!a || (a.sec ? !a.sec.some(([s]) => s === d) : !Number.isFinite(d))) throw new Error('Çizim dosyası bozuk'); }
  return { ...v };
}
function birlestir(r, a, d) {
  const R = { ...r }, A = { ...a };
  for (const [k, v] of Object.entries(d)) if (!['kafa', 'probTur', 'probHizli', 'probHiz'].includes(k)) (ALAN.get(k).yer === 'sac' ? R : A)[k] = v;
  if ('kafa' in d) A.prob = A.prob.replace(KAFA, (_, b) => b + d.kafa);
  const tur = TUR[problar(A.prob).length]; // daha çok kademe elle yazılmıştır, dokunulmaz
  if (tur) { if (d.probTur && d.probTur !== tur) A.prob = kademe(A.prob, d.probTur); const iki = (d.probTur ?? tur) === 'iki'; if (iki && 'probHizli' in d) A.prob = hizYaz(A.prob, 0, d.probHizli); if ('probHiz' in d) A.prob = hizYaz(A.prob, iki ? 1 : 0, d.probHiz); }
  if (d.girisTur === 'off') { R.leadin = 0; delete R.girisTur; }
  return { recete: R, ayar: A };
}
// → { recete, ayar, hata }
export function etkin(r, a, d) {
  for (const [k, v] of Object.entries(d)) { const f = ALAN.get(k); if (f.sec ? !f.sec.some(([s]) => s === v) : !Number.isFinite(v)) return { recete: r, ayar: a, hata: f.ad + (f.sec ? ' seçilmedi' : ': sayı yaz') }; }
  const e = birlestir(r, a, d);
  if (d.girisTur && d.girisTur !== 'off' && !(e.recete.leadin > 0)) return { ...e, hata: 'Giriş boyu 0: boyunu yaz ya da girişi "Yok" yap' };
  return { ...e, hata: dogrula(e.recete) ?? ayarDogrula({ ...e.ayar, kose: a.kose ?? 'fl' }) ?? (e.ayar.guvenliZ < e.recete.delmeZ ? 'Güvenli yükseklik, delme yüksekliğinden az' : null) ?? (Number(KAFA.exec(e.ayar.prob)?.[2]) > 0 ? 'Kafa ofseti artı olamaz: torç saca değer (örnek: -2)' : null) };
}
export const kalici = birlestir;
