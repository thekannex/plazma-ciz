// Makine ayarları. Sıfır köşesinin varsayılanı yoktur: ilk açılışta sorulur.
export const KOSE_ADI = { fl: 'Ön sol', fr: 'Ön sağ', bl: 'Arka sol', br: 'Arka sağ' };
export const hazirAyar = () => ({ kose: null, guvenliZ: 10, prob: 'G91\nG38.2 Z-50 F60\nG90\nG10 L20 P1 Z-2', bindirme: 1, delikHizi: 60, yon: 'std', sMax: 1000 });
// Prob her delmede koşar: yalnız aşağı ölçüm, yukarı çekilme, bekleme ve Z sıfırı yazabilir. X/Y'ye ya da başka sıfıra dokunan satır kesimi kaydırır.
export function probDenetle(metin) {
  if (typeof metin !== 'string') return 'Prob satırları boş';
  let rel = false, olctu = false, sifir = false;
  for (const ham of metin.split(/\r?\n/)) {
    let s = ham.replace(/;.*$/, '').replace(/\([^)]*\)/g, '').replace(/\s+/g, '').toUpperCase(), m;
    if (!s) continue;
    if (sifir) return 'Prob: G10 satırından sonra başka komut olamaz (' + ham.trim() + ')';
    if (s.startsWith('G91') && !/^G91\./.test(s)) { rel = true; s = s.slice(3); if (!s) continue; }
    if (s === 'G90') rel = false;
    else if ((m = /^G38\.2Z(-?[\d.]+)F([\d.]+)$/.exec(s))) {
      if (!rel) return 'Prob: G38.2 satırından önce G91 olmalı';
      if (!(+m[1] < 0 && +m[1] >= -200)) return 'Prob: G38.2 aşağı inmeli (Z eksi, en çok 200 mm)';
      if (!(+m[2] >= 10 && +m[2] <= 1000)) return 'Prob: G38.2 hızı F10 ile F1000 arasında olmalı';
      olctu = true;
    } else if ((m = /^G0?[01]Z([\d.]+)(F[\d.]+)?$/.exec(s))) { if (!rel || !(+m[1] > 0 && +m[1] <= 50)) return 'Prob: yalnız G91 ile yukarı çekilebilir (' + ham.trim() + ')'; olctu = false; }
    else if (/^G0?4P[\d.]+$/.test(s)) continue;
    else if ((m = /^G10L20P[01]Z(-?[\d.]+)$/.exec(s))) {
      if (rel) return 'Prob: G10 satırından önce G90 olmalı';
      if (!olctu) return 'Prob: G10, G38.2 ölçümünün hemen ardından gelmeli';
      if (!(Math.abs(+m[1]) <= 10)) return 'Prob: G10 satırındaki Z -10 ile 10 arasında olmalı';
      sifir = true;
    } else return 'Prob satırlarında izin verilmeyen komut: ' + ham.trim();
  }
  return sifir ? null : 'Prob satırlarında G38.2 ve G10 L20 P1 Z bulunmalı';
}
export function ayarDogrula(a) {
  if (!KOSE_ADI[a?.kose]) return 'Sıfır köşesi seçilmedi';
  if (!(Number.isFinite(a.guvenliZ) && a.guvenliZ >= 3 && a.guvenliZ <= 100)) return 'Güvenli yükseklik 3 ile 100 mm arasında olmalı';
  for (const [k, ad, x, y] of [['bindirme', 'Bindirme', 0, 10], ['delikHizi', 'Küçük delik hızı', 20, 100], ['sMax', 'S değeri', 100, 100000]]) if (!(Number.isFinite(a[k]) && a[k] >= x && a[k] <= y)) return `${ad} ${x} ile ${y} arasında olmalı`;
  if (a.yon !== undefined && a.yon !== 'std' && a.yon !== 'rev') return 'Kesim yönü bilinmiyor';
  return probDenetle(a.prob);
}
export function ayarOku(v) {
  const a = { ...hazirAyar(), ...v };
  if (typeof v !== 'object' || !v || ayarDogrula({ ...a, kose: a.kose ?? 'fl' })) throw new Error('Ayar dosyası bozuk');
  return a;
}
