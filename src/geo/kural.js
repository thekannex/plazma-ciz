// Üretilen G-code'un plazma kurallarına uyup uymadığını denetler (FreeCAD'in üretmediği kısım).
// Tabletin yorumlayıcısıyla çözer; üretim kodundan bağımsızdır. Boş dizi = temiz.
import { interpret, isCutMove } from '../tablet/interp.js';
import { icinde } from './sekil.js';
import { probDenetle } from '../ayar.js';

const esit = (a, b) => a !== undefined && a !== null && Math.abs(a - b) < 1e-3;
const deger = (l, h) => l?.words.find((w) => w.letter === h)?.value;

// Yerinde iniş: torç açık, yalnız Z değişir
const dikInis = (l) => !l.arc && l.from[0] === l.to[0] && l.from[1] === l.to[1];
// Konturun ilk ilerleyen kesim satırı (girişin başı); delmeden sonraki dik iniş sayılmaz
export function ilkKesim(P, c) {
  for (let i = c.torchOnLine; i <= (c.torchOffLine ?? P.lines.length - 1); i++) if (isCutMove(P.lines, i) && !dikInis(P.lines[i])) return i;
  return null;
}

// Kontur → kesim yolunun noktaları (yaylar en çok 5 derecede bir ve 0,01 mm sapmayla)
export function kesimYolu(P, c) {
  const o = [], son = c.torchOffLine ?? P.lines.length - 1;
  for (let i = c.torchOnLine; i < son; i++) {
    const l = P.lines[i];
    if (!isCutMove(P.lines, i) || dikInis(l)) continue;
    if (!o.length) o.push([l.from[0], l.from[1]]);
    if (l.arc) {
      const { cx, cy, cw } = l.arc, r = Math.hypot(l.from[0] - cx, l.from[1] - cy), a0 = Math.atan2(l.from[1] - cy, l.from[0] - cx);
      let d = Math.atan2(l.to[1] - cy, l.to[0] - cx) - a0;
      if (cw && d >= -1e-9) d -= Math.PI * 2; if (!cw && d <= 1e-9) d += Math.PI * 2;
      const n = Math.max(1, Math.ceil(Math.abs(d) / Math.min(0.0873, 2 * Math.acos(1 - Math.min(1, 0.01 / r)))));
      for (let k = 1; k < n; k++) o.push([cx + r * Math.cos(a0 + (d * k) / n), cy + r * Math.sin(a0 + (d * k) / n)]);
    }
    o.push([l.to[0], l.to[1]]);
  }
  return o;
}

// ozel: kesim başına { recete, ayar } (şekle özel değerler); yoksa hepsi toplu değerlere uymalı
// sacli: iş belli bir saca yerleştirilmiş; köşenin dışına çıkıp çıkmadığına burada değil, sacın kendisine göre bakılır
export function kuralDenetle(gcode, { recete: genel, ayar, konturSayisi, ozel = [], sacli = false }) {
  const h = [], ekle = (s) => { if (h.length < 20) h.push(s); };
  let P;
  try { P = interpret(gcode); } catch (e) { return ['G-code çözülemedi: ' + e.message]; }
  const L = P.lines, C = P.contours;
  if (C.length !== konturSayisi) ekle(konturSayisi + ' kontur bekleniyordu, G-code\'da ' + C.length + ' kesim var');
  const kucuk = Math.max(6, 2.5 * genel.kalinlik);

  const prob = probDenetle(ayar.prob); if (prob) ekle(prob);
  if (L.filter((l) => l.words.some((w) => w.letter === 'G' && w.value === 10)).length !== C.length) ekle('Kesim sayısı ile sıfırlama (G10) sayısı farklı');

  let torc = false, birim = false, mutlak = false;
  L.forEach((l, i) => {
    const n = 'Satır ' + (i + 1) + ': ', S = deger(l, 'S'), M = l.words.filter((w) => w.letter === 'M').map((w) => w.value), G = l.words.filter((w) => w.letter === 'G').map((w) => w.value);
    if (M.some((m) => m !== 3)) ekle(n + 'yalnızca M3 beklenir (M5 dahil başka M kodu olmamalı)');
    if (G.includes(21)) birim = true;
    if (G.includes(90)) mutlak = true;
    if (l.motion && (!birim || !mutlak)) ekle(n + 'G21/G90 yazılmadan hareket var');
    if (torc && (l.motion === 'G0' || G.some((g) => g >= 38 && g < 39) || G.includes(10))) ekle(n + 'torç açıkken boşta hareket ya da prob');
    if (M.includes(3) && S === undefined) ekle(n + 'M3 yanında S yok');
    if (!M.includes(3) && S > 0 && !torc) ekle(n + 'torç kapalıyken S değeri torcu yakar');
    if (S !== undefined && S !== 0 && !esit(S, ayar.sMax)) ekle(n + 'beklenmeyen S değeri');
    torc = l.torch;
  });
  if (torc) ekle('Dosya torç açıkken bitiyor');

  const yollar = C.map((c, i) => {
    const ad = (i + 1) + '. kesim: ', recete = ozel[i]?.recete ?? genel, kucukHiz = Math.round((recete.hiz * (ozel[i]?.ayar ?? ayar).delikHizi) / 100);
    const sira = [c.probeLine, c.offsetLine, c.pierceZLine, c.torchOnLine, c.delayLine, c.firstCutLine, c.torchOffLine];
    if (sira.some((v) => v === null)) { ekle(ad + 'prob, delme, bekleme ya da kapanış eksik'); return null; }
    if (sira.some((v, k) => k && v <= sira[k - 1])) ekle(ad + 'prob → delme yüksekliği → torç → bekleme → kesim → kapanış sırası bozuk');
    if (!esit(L[c.pierceZLine].to[2], recete.delmeZ)) ekle(ad + 'delme yüksekliği ' + L[c.pierceZLine].to[2] + ', reçetede ' + recete.delmeZ);
    if (!esit(deger(L[c.delayLine], 'P'), recete.delmeSn)) ekle(ad + 'delme beklemesi reçeteden farklı');
    if (c.relativeCut || c.relativeXY) ekle(ad + 'göreli hareket var');
    const yol = kesimYolu(P, c), xs = yol.map((p) => p[0]), ys = yol.map((p) => p[1]);
    // Torç önce olduğu yerde kesim yüksekliğine iner; giriş ve kesim baştan sona o yükseklikte yapılır
    const hizlar = new Set();
    for (let k = c.torchOnLine; k < c.torchOffLine; k++) if (isCutMove(L, k)) {
      if (!esit(L[k].to[2], recete.kesimZ)) { ekle(ad + 'kesim yüksekliği ' + L[k].to[2] + ', reçetede ' + recete.kesimZ); break; }
      if (dikInis(L[k])) continue; // inişin hızı ayrıdır
      if (!esit(L[k].from[2], recete.kesimZ)) { ekle(ad + 'torç ilerlerken alçalıyor, önce kesim yüksekliğine inmeli'); break; }
      hizlar.add(L[k].feed);
    }
    if (yol.length < 3) { ekle(ad + 'kesim yolu yok'); return null; }
    const boyut = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), beklenen = [recete.hiz, ...(boyut < kucuk + 2 * recete.leadin + 2 ? [kucukHiz] : [])];
    if (hizlar.size !== 1 || !beklenen.some((b) => esit([...hizlar][0], b))) ekle(ad + 'hız ' + [...hizlar].join('/') + ', reçetede ' + recete.hiz);
    // Kesin küçük: girişi dahil bütün yol sınırın altında
    else if (boyut < kucuk - 0.05 && !esit([...hizlar][0], kucukHiz)) ekle(ad + 'küçük delik yavaşlatılmamış');
    return yol;
  });

  // İçteki önce: bir kesim, kendinden önce düşürülmüş bir konturun içinde başlayamaz
  const kutular = yollar.map((y) => y && [Math.min(...y.map((p) => p[0])), Math.min(...y.map((p) => p[1])), Math.max(...y.map((p) => p[0])), Math.max(...y.map((p) => p[1]))]);
  dis: for (let i = 1; i < yollar.length; i++) for (let j = 0; j < i; j++) {
    const y = yollar[i], b = kutular[j];
    if (!y || !b) continue;
    const p = y[Math.floor(y.length / 2)];
    if (p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] && icinde(p, yollar[j])) { ekle((i + 1) + '. kesim, daha önce kesilen ' + (j + 1) + '. konturun içinde'); if (h.length >= 20) break dis; }
  }
  if (ayar.kose !== 'fl' && !gcode.startsWith('; PLAZMA-SIFIR-KOSE: ' + ayar.kose + ' ')) ekle('Sıfır köşesi başlıkta yazmıyor');
  const b = P.bounds, pay = -1e-6;
  if (P.xyUnknown || !b) ekle('Hareket sınırı bilinmiyor');
  else if (!sacli && (ayar.kose[1] === 'r' ? -b.max[0] : b.min[0]) < pay || !sacli && (ayar.kose[0] === 'b' ? -b.max[1] : b.min[1]) < pay) ekle('Hareket, sıfır köşesinin sac tarafından dışarı çıkıyor');
  return h;
}
