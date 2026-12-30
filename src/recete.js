// Malzeme reçeteleri. Hazır değerler eski programın DEFAULTS tablosuyla aynıdır (testle denetlenir):
// 60 A hava plazması, makineli torç, korumasız sarf; başlangıç noktasıdır.
const HAZIR = [
  ['m1', 'Siyah sac 1 mm', 1, 1.2, 8000, 3.0, 0.1, 1.5, 3, 40, 5.5, 'İnce sac: akımı düşürmek çarpılmayı azaltır'],
  ['m2', 'Siyah sac 2 mm', 2, 1.3, 6500, 3.0, 0.2, 1.5, 3, 50, 5.5, ''],
  ['m3', 'Siyah sac 3 mm', 3, 1.5, 5000, 3.8, 0.3, 1.5, 4, 60, 5.5, ''],
  ['m4', 'Siyah sac 4 mm', 4, 1.6, 4000, 3.8, 0.4, 1.5, 4, 60, 5.5, ''],
  ['m5', 'Siyah sac 5 mm', 5, 1.7, 3000, 3.8, 0.5, 1.5, 5, 60, 5.5, ''],
  ['m6', 'Siyah sac 6 mm', 6, 1.8, 2300, 3.8, 0.6, 1.5, 5, 60, 5.5, ''],
  ['m7', 'Siyah sac 8 mm', 8, 1.9, 1500, 4.5, 0.8, 1.5, 6, 60, 5.5, ''],
  ['m8', 'Siyah sac 10 mm', 10, 2.0, 1000, 4.5, 1.0, 1.5, 7, 60, 5.5, ''],
  ['m11', 'Siyah sac 12 mm', 12, 2.1, 700, 5.0, 1.3, 1.5, 8, 60, 5.5, 'Delme sınırı: nozul ömrü kısalır'],
  ['m12', 'Siyah sac 15 mm', 15, 2.3, 450, 6.0, 1.8, 1.5, 10, 60, 5.5, 'Kenardan başlatma önerilir'],
  ['m9', 'Paslanmaz 2 mm', 2, 1.3, 5000, 3.0, 0.2, 1.5, 3, 50, 5.5, ''],
  ['m13', 'Paslanmaz 3 mm', 3, 1.5, 3800, 3.8, 0.3, 1.5, 4, 60, 5.5, ''],
  ['m10', 'Alüminyum 3 mm', 3, 1.6, 5000, 3.8, 0.3, 1.5, 4, 60, 5.5, ''],
  ['m14', 'Alüminyum 6 mm', 6, 1.9, 2500, 3.8, 0.5, 1.5, 5, 60, 5.5, ''],
];
export const ALANLAR = [
  ['ad', 'Ad'], ['kalinlik', 'Kalınlık mm'], ['kerf', 'Kerf mm'], ['hiz', 'Hız mm/dk'], ['delmeZ', 'Delme yük. mm'], ['delmeSn', 'Delme sn'],
  ['kesimZ', 'Kesim yük. mm'], ['leadin', 'Giriş mm'], ['amper', 'Akım A'], ['hava', 'Hava bar'], ['not', 'Not'],
];
export const hazirReceteler = () => HAZIR.map((r) => Object.fromEntries([['id', r[0]], ...ALANLAR.map(([k], i) => [k, r[i + 1]])]));

const SINIR = [['kalinlik', 'Kalınlık', 0.3, 50], ['kerf', 'Kerf', 0.3, 5], ['hiz', 'Hız', 100, 15000], ['delmeSn', 'Delme süresi', 0.1, 10], ['leadin', 'Giriş', 0, 20]];
export function dogrula(r) {
  if (!r || typeof r.ad !== 'string' || !r.ad.trim()) return 'Reçetenin adı boş';
  for (const [k, ad, a, b] of SINIR) if (!(Number.isFinite(r[k]) && r[k] >= a && r[k] <= b)) return `${ad} ${a} ile ${b} arasında olmalı`;
  if (r.girisTur !== undefined && !['arc', 'straight', 'off'].includes(r.girisTur)) return 'Giriş türü bilinmiyor';
  if (r.leadin > 0 && r.leadin < r.kerf) return 'Giriş 0 ya da en az kerf kadar olmalı, yoksa parçanın kenarı delinir';
  if (!(Number.isFinite(r.kesimZ) && r.kesimZ >= 0.5 && r.kesimZ <= 20)) return 'Kesim yüksekliği 0.5 ile 20 arasında olmalı';
  if (!(Number.isFinite(r.delmeZ) && r.delmeZ >= r.kesimZ && r.delmeZ <= 30)) return 'Delme yüksekliği kesim yüksekliğinden az olamaz (en çok 30)';
  return null;
}
export function recetelerOku(v) {
  if (!Array.isArray(v) || !v.length || v.some((r) => typeof r?.id !== 'string' || dogrula(r))) throw new Error('Reçete dosyası bozuk');
  return v;
}
