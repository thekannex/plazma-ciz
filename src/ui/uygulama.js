// Başlatma ve girişler: fare, mouse pad, klavye, dosya
import { Belge, belgeOku, kont, topKutu, kutusu } from '../belge.js';
import { Tuval, RENK, kisa } from './tuval.js';
import { Araclar, ARACLAR, CIZIM, PARCALAR, vur, koseBul } from './araclar.js';
import { yakala, yakalamaNoktalari, izgara, izgaraSec, IZGARALAR } from './yakala.js';
import { Panel, kacis } from './panel.js';
import { Hazirlik } from './hazirla.js';
import { simge } from './simge.js';
import { tasi, uzak } from '../geo/sekil.js';
import { kirp, kirpBul, yuvarla, cevir, aynala, merkez, olcekle, serbestMi, tamKutu } from '../geo/duzenle.js';
import { yaziTipi } from '../geo/yazi.js';
import { dxfOku } from '../ice/dxf.js';
import { svgOku } from '../ice/svg.js';
import { grupla } from '../ice/grupla.js';
import { hazirReceteler, recetelerOku } from '../recete.js';
import { hazirAyar, ayarOku } from '../ayar.js';
import { dinle } from './ertele.js';
import { GDepo } from '../makine/gdepo.js';
import { MakineEkrani } from './makine.js';
import { Makine } from '../makine/makine.js';
import { YerlesimEkrani } from './yerlesim.js';
import { Raf, artikOku } from '../artik.js';

const pk = window.pk, $ = (i) => document.getElementById(i), MAC = pk.platform === 'darwin';
const cv = $('masa'), belge = new Belge(), a = new Araclar(belge), tuval = new Tuval(cv, belge), panel = new Panel($('secimPanel'), belge, a, () => tuval.ciz());
let fare = null, yak = null, SP = [], tut = null, sonDosya = null, hz = null, bildirT = 0, pano = [], yakalaAcik = true, bosluk = false, adim = 1, me = null, yer_ = null, masaSig = false;

export function bildir(m, kotu = false) { const b = $('bildirim'); b.textContent = m; b.className = kotu ? 'kotu' : ''; b.hidden = false; clearTimeout(bildirT); bildirT = setTimeout(() => { b.hidden = true; }, kotu ? 12000 : 5000); }

// ---- kayıt ----
let otoT = 0, kayitAcik = false; // kayıt okunmadan önce yazılırsa eski çizim silinir
const otoMetin = () => JSON.stringify({ ...belge.json(), dosya: belge.yol, kirli: belge.kirli });
function oto() { if (!kayitAcik) return; clearTimeout(otoT); otoT = setTimeout(() => pk.otomatikKayit(otoMetin()).catch((e) => bildir('Otomatik kayıt yapılamıyor: ' + e.message, true)), 300); }
let kapanisSoru = false;
pk.kapaniyor(async () => {
  clearTimeout(otoT);
  if (me?.m.riskli) { pk.kapanisSoruluyor(); if (kapanisSoru) return; $('pencere').close(); }
  try { kapanisSoru = true; if (me && !(await me.kapanabilir())) return; } catch (e) { bildir(e.message, true); } finally { kapanisSoru = false; }
  try { await pk.kapat(kayitAcik ? otoMetin() : null); } catch (e) { bildir('Çizim saklanamadı: ' + e.message + '. "Kaydet" ile başka yere kaydet. Yeniden kapatırsan son değişiklikler kaybolur.', true); }
});
const PROGRAM = `Plazma Çiz ${pk.surum}`; $('surum').textContent = PROGRAM;
function baslik() { const ad = belge.yol?.split(/[\\/]/).pop() ?? 'Adsız çizim'; $('dosyaAdi').textContent = ad + (belge.kirli ? ' •' : ''); document.title = ad + ' · ' + PROGRAM; secimDugmeleri(); }
async function kaydet(yeniAd = false) {
  if (belge.kilit && (yeniAd || !belge.yol)) return bildir('Kesim sürüyor: kayıt penceresi DUR\'u örter, bitince kaydet. Çizim kendiliğinden saklanıyor.', true);
  const surum = belge.surum, metin = JSON.stringify(belge.json());
  try { const y = await pk.kaydet('plazma', metin, belge.yol?.split(/[\\/]/).pop() ?? 'parca.plazma', yeniAd ? null : belge.yol); if (!y) return; belge.yol = y; if (belge.surum === surum) belge.kirli = false; baslik(); oto(); bildir('Kaydedildi: ' + y); } catch (e) { bildir('Kaydedilemedi: ' + e.message, true); }
}
const birakilsin = () => !belge.kirli || !belge.sekiller.length || confirm('Bu çizimde kaydedilmemiş değişiklik var. Bırakılsın mı?');
const kilitli = () => { if (belge.kilit) bildir('Kesim sürüyor: çizim kilitli', true); return belge.kilit; };
belge.addEventListener('kilitli', kilitli);
function yeniCizim() { if (kilitli() || !birakilsin()) return; adimSec(1); panel.not = ''; belge.yukle({ sekiller: [] }); aracSec('sec'); tuval.sigdir(); }

// ---- dosya açma ----
const GKOD = /\.(gcode|nc|tap|ngc|gc|cnc)$/i;
function dosyaAc({ ad, yol, veri }, birim) {
  if (kilitli()) return;
  try {
    if (/\.plazma$/i.test(ad)) {
      const v = belgeOku(JSON.parse(new TextDecoder().decode(veri))); if (!birakilsin()) return;
      adimSec(1); panel.not = ''; belge.yukle(v, yol || null); aracSec('sec'); tuval.sigdir(); return;
    }
    if (GKOD.test(ad)) { adimSec(3); me.dosyaAc({ ad, metin: new TextDecoder().decode(veri) }); return; }
    const svg = /\.svg$/i.test(ad); if (!svg && !/\.dxf$/i.test(ad)) { bildir('Bu tür açılamıyor: ' + ad + '. DXF, SVG, .plazma ya da G-code olmalı.', true); return; }
    const r = svg ? svgOku(new TextDecoder().decode(veri)) : dxfOku(new TextDecoder('latin1').decode(veri), { birim });
    const at = Object.entries(r.atlanan).map(([k, n]) => k + ' ×' + n).join(', ');
    if (!r.konturlar.length) { bildir(ad + ': kesilebilir çizgi bulunamadı' + (at ? ' (' + at + ')' : ''), true); return; }
    // Yeniden birim seçiliyorsa öncekinin yerine geçer
    const eski = birim ? new Set(sonDosya.idler) : new Set(), kalan = belge.sekiller.filter((s) => !(eski.has(s.id) && s.type === 'import'));
    const g = grupla(r.konturlar, belge.yeniId(), kalan.length ? topKutu(kalan)[2] + 20 : 0), b = topKutu(g), acik = r.konturlar.filter((k) => !k.closed).length;
    sonDosya = { ad, yol, veri, idler: g.map((s) => s.id) };
    const inc = r.birim === 'inch', dugme = svg ? '' : `<button data-not="${inc ? 'mm' : 'inch'}">${inc ? 'mm' : 'İnç'} olarak aç</button>`;
    panel.not = `<div class="not"><b>${kacis(ad)}</b><br>${r.konturlar.length - acik} kapalı kontur<br>Ölçü: <b>${kisa(b[2] - b[0])} × ${kisa(b[3] - b[1])} mm</b>`
      + (r.birim === 'yok' ? '<br><span class="kotu">Dosyada birim yazmıyor, ölçüyü kontrol et.</span>' : inc ? '<br>İnçten mm\'ye çevrildi.' : '') + (acik ? `<br><span class="kotu">${acik} açık çizgi var, kırmızı görünüyor.</span>` : '')
      + (at ? `<br><span class="kotu">Alınamayan: ${kacis(at)}</span>` : '') + `<br>${dugme} <button data-not="kapat">Tamam</button></div>`;
    adimSec(1); aracSec('sec'); belge.degistir([...kalan, ...g], sonDosya.idler); tuval.sigdir();
  } catch (e) { bildir(ad + ' açılamadı: ' + e.message, true); }
}
panel.notIs = (n) => { panel.not = ''; if (n === 'kapat' || !sonDosya) panel.goster(); else dosyaAc(sonDosya, n); };
async function ac() { if (kilitli()) return; try { const d = await pk.ac(); if (d) dosyaAc(d); } catch (e) { bildir('Açılamadı: ' + e.message, true); } }

// ---- adımlar ---- Ekranda 1 Çizim, 2 Yerleşim, 3 Kesim, 4 Makine. İç numaraları: Çizim 1, Kesim 2, Makine 3, Yerleşim 4. Çizim yalnız 1'de değişir
const ADIMLAR = [['Çizim', 1], ['Yerleşim', 4], ['Kesim', 2], ['Makine', 3]];
function adimSec(n) {
  if (n === adim) return; adim = n; document.body.dataset.adim = n;
  document.querySelectorAll('#adimlar button').forEach((b) => { if (Number(b.dataset.git) === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $('sagTik').hidden = $('parcalar').hidden = true; if (n > 1) { if (a.arac !== 'sec') aracSec('sec'); belge.sec([]); }
  if (n !== 2) hz?.sekil.birak();
  if (n !== 4 && yer_) yer_.secili = yer_.sirada = null; hz?.gorunus(); yer_?.goster(); masaSig = false; cv.style.cursor = imlec(); me?.guncelle(); secimDugmeleri(); tuval.ciz();
}
function sigdir() { const h = adim === 3 && me?.masa; masaSig = !!h && !masaSig; if (masaSig) tuval.sigdir(h); else tuval.sigdir((adim === 3 ? me?.dosyaKutusu : undefined) ?? (tuval.sahne ? yer_.kutu : undefined)); }

// ---- araçlar ----
function aracSec(t) {
  if (t !== 'sec') { if (kilitli()) return; adimSec(1); }
  a.arac = t; a.sifirla(); yak = null; tut = null;
  document.querySelectorAll('[data-arac]').forEach((b) => { b.classList.toggle('acikDugme', b.dataset.arac === t); b.setAttribute('aria-pressed', b.dataset.arac === t); });
  cv.style.cursor = t === 'sec' ? 'default' : 'crosshair';
  document.querySelectorAll('.acilir').forEach((d) => { d.hidden = true; });
  if (t !== 'sec') { if (tuval.yolu || tuval.hataOge.length) hz?.gecersiz(); belge.sec([]); } else panel.goster();
  ustune(); tuval.ciz();
}
function parca(t) {
  $('parcalar').hidden = true; if (kilitli()) return; adimSec(1);
  aracSec('sec'); panel.not = ''; const s = { type: t, x: 0, y: 0, ...PARCALAR[t][1] }, b = kutusu(s), l = belge.sekiller;
  belge.ekle([tasi(s, (l.length ? topKutu(l)[2] + 20 : 0) - b[0], -b[1])]); tuval.sigdir(); panel.odakla();
}
function ustune() { yak = fare && (CIZIM.includes(a.arac) || a.arac === 'text') ? (yakalaAcik ? yakala(tuval.dunya(fare), tuval.v.s, SP, a.pts, tuval.gorunen()) : { p: tuval.dunya(fare), k: '', g: [] }) : null; }
const hedef = () => (yak ? a.hedef(yak.p) : null);
function tikla() {
  const p = tuval.dunya(fare), tol = 14 / tuval.v.s;
  if (a.arac === 'kirp') { const y = kirp(belge.sekiller, p, 9 / tuval.v.s); if (y !== belge.sekiller) belge.degistir(y, []); return; }
  if (a.arac === 'yuvarla') {
    const k = koseBul(belge.sekiller, p, tol); if (!k) return;
    try {
      const cs = kont(k.s).map((c, i) => (i === k.konturNo ? yuvarla(c, k.no, a.yaricap) : c)), y = cs.length === 1 ? { type: 'path', id: k.s.id, pts: cs[0].pts, closed: cs[0].closed } : { type: 'import', id: k.s.id, cs }, oz = { ...k.s.oz }, sil = oz[k.konturNo]?.sil; delete oz[k.konturNo]; if (sil) oz[k.konturNo] = { sil }; if (Object.keys(oz).length) y.oz = oz; // yuvarlanan çizginin nokta sırası değişti
      belge.degistir(belge.sekiller.map((s) => (s === k.s ? y : s)));
    } catch (e) { bildir(e.message, true); }
    return;
  }
  if (a.arac === 'text') { const q = yak.p; aracSec('sec'); belge.ekle([{ type: 'text', x: q[0], y: q[1], metin: 'YAZI', h: 30 }]); panel.odakla(); return; }
  a.tikla(yak.p); if (!a.pts.length && a.arac !== 'line') tuval.ciz();
}

// ---- üst çizim: hayalet, yakalama, tutamak ----
const tutamak = () => { if (adim > 1 || a.arac !== 'sec' || !belge.secim.length || tuval.yolu) return null; const b = topKutu(belge.secili()), q = tuval.ekran([(b[0] + b[2]) / 2, b[3]]); return [q[0], q[1] - 26]; };
// Seçimin köşe ve kenar tutamakları (boyutlandırma). Kenar tutamağı yalnız oran korunmuyorken.
function tutamaklar() {
  if (adim > 1 || a.arac !== 'sec' || !belge.secim.length || tuval.yolu || tut?.tasi || tut?.kutu) return [];
  const l = belge.secili(), b = l.some((s) => s.type === 'slot') ? tamKutu(l) : topKutu(l), A = tuval.ekran([b[0], b[3]]), B = tuval.ekran([b[2], b[1]]), serbest = l.every(serbestMi) && !panel.korunur(l), en = B[0] - A[0], boy = B[1] - A[1], o = [];
  if (!Number.isFinite(en)) return o;
  for (const i of [0, 0.5, 1]) for (const j of [0, 0.5, 1]) { if (i === 0.5 && j === 0.5) continue; const kenar = i === 0.5 || j === 0.5; if (kenar && (!serbest || (i === 0.5 ? en : boy) < 44)) continue; if (!kenar && en < 12 && boy < 12) continue; o.push({ i, j, b, serbest, q: [A[0] + en * i, B[1] - boy * j] }); }
  return o;
}
const IMLEC = (h) => (h.i === 0.5 ? 'ns-resize' : h.j === 0.5 ? 'ew-resize' : h.i === h.j ? 'nesw-resize' : 'nwse-resize');
function imlec() {
  if (tut?.kaydir) return 'grabbing'; if (tut?.giris) return 'grabbing'; if (adim === 2 && !bosluk && fare && hz) { const q = hz.sekil.imlec(tuval, fare); if (q) return q; } if (adim === 4 && !bosluk && fare && yer_) { const q = tut?.kopya ? 'grabbing' : yer_.imlec(tuval.dunya(fare)); if (q) return q; } if (bosluk || adim > 1) return 'grab'; if (a.arac !== 'sec') return 'crosshair'; if (!fare || tut) return cv.style.cursor || 'default';
  const h = tutamaklar().find((k) => uzak(k.q, fare) < 9); if (h) return IMLEC(h); const t = tutamak(); if (t && uzak(t, fare) < 12) return 'grab';
  return vur(belge.sekiller, tuval.dunya(fare), 9 / tuval.v.s) ? 'move' : 'default';
}
tuval.once = () => me?.gorunum(tuval); tuval.ustCiz = () => {
  if (tuval.sahne && !tuval.gizli) yer_.sacCiz(tuval); if (adim === 4) yer_?.ciz(tuval); me?.ciz(tuval); if (adim === 2) hz?.sekil.ciz(tuval, fare); tuval.fare = fare; $('oran').textContent = '%' + Math.round(tuval.v.s * 50);
  const c = tuval.cx, p = hedef(), g = a.hayalet(p), s = tuval.v.s;
  if (g) { tuval.sekilCiz(kont(g), RENK.secili, 2); a.pts.forEach((q) => tuval.nokta(q, RENK.secili, 3.5)); }
  if (fare && a.arac === 'kirp') { const k = kirpBul(belge.sekiller, tuval.dunya(fare), 9 / s); if (k) tuval.sekilCiz([{ pts: k.silinen, closed: false }], RENK.hata, 4); }
  if (fare && a.arac === 'yuvarla') { const k = koseBul(belge.sekiller, tuval.dunya(fare), 14 / s); if (k) tuval.nokta(k.p, RENK.dis, 6); }
  if (tut?.kutu && tut.oldu) { const sol = fare[0] < tut.yer[0]; c.setLineDash(sol ? [5, 4] : []); c.strokeStyle = sol ? RENK.yakala : RENK.secili; c.fillStyle = sol ? 'rgba(29,158,85,.12)' : 'rgba(47,125,225,.12)'; c.lineWidth = 1; const d = [tut.yer[0], tut.yer[1], fare[0] - tut.yer[0], fare[1] - tut.yer[1]]; c.fillRect(...d); c.strokeRect(...d); c.setLineDash([]); }
  for (const h of tutamaklar()) { c.fillStyle = '#fff'; c.strokeStyle = RENK.secili; c.lineWidth = 1.5; c.fillRect(h.q[0] - 4, h.q[1] - 4, 8, 8); c.strokeRect(h.q[0] - 4, h.q[1] - 4, 8, 8); }
  const t = tutamak();
  if (t) { c.strokeStyle = RENK.secili; c.lineWidth = 1.5; c.beginPath(); c.moveTo(t[0], t[1] + 7); c.lineTo(t[0], t[1] + 24); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(t[0], t[1], 7, 0, 7); c.fill(); c.stroke(); if (tut?.don !== undefined) yazi(kisa(tut.don) + '°', [t[0] + 14, t[1] + 4], RENK.secili); }
  if (yak) {
    const q = tuval.ekran(yak.p);
    for (const h of yak.g) { const z = tuval.ekran(h); c.setLineDash([4, 4]); c.strokeStyle = RENK.dis; c.lineWidth = 1; c.beginPath(); c.moveTo(z[0], z[1]); c.lineTo(q[0], q[1]); c.stroke(); c.setLineDash([]); }
    if (yak.k && yak.k !== 'hiza') { tuval.isaret(yak.p, yak.k); yazi(yak.k, [q[0] + 10, q[1] - 9], '#14713c'); } else tuval.nokta(yak.p, RENK.cizgi, 2.5);
  }
  olcu(p); $('ipucu').textContent = ipucu(); const d = fare && (yak?.p ?? tuval.dunya(fare)); $('konum').textContent = d ? `X ${kisa(d[0])}   Y ${kisa(d[1])}   ızgara ${izgara(s)} mm` : '';
};
function yazi(m, p, r) { const c = tuval.cx; c.font = '600 12px system-ui'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = r; c.fillText(m, p[0], p[1]); }
function olcu(p) {
  const d = $('olcu'), f = a.alanlar(); if (!f.length || !p || !fare) { d.hidden = true; return; }
  const v = a.canli(p); d.innerHTML = f.map((n, i) => `<span class="${i === a.alanNo ? 'sec ' : ''}${a.yazilan[i] ? 'yazili' : ''}">${n} ${kacis(a.yazilan[i] || kisa(v[i]))}</span>`).join(''); d.hidden = false;
  d.style.left = Math.min(fare[0] + 18, tuval.W - d.offsetWidth - 6) + 'px'; d.style.top = Math.min(fare[1] + 20, tuval.H - 40) + 'px';
}
function ipucu() {
  if (adim === 3) return me?.m.hareketli ? 'Esc ya da boşluk: DUR' : 'Sürükle: masayı kaydır · ⛶ Ekrana sığdır: iş / bütün masa'.replace('⛶ ', '');
  if (adim === 4) return yer_?.ipucu() ?? '';
  if (adim === 2 && hz?.sekil.ipucu()) return hz.sekil.ipucu();
  if (adim === 2 && !tuval.yolu) return 'Ayarları seç, "Kesime hazırla"ya bas. Çizimi değiştirmek için 1 Çizim\'e dön.';
  if (tuval.yolu) return adim === 2 ? 'Bir şekle tıkla: yalnız onun ayarları ve giriş noktası açılır. Sürükle: masayı kaydır.' : 'Numaralar kesim sırası. Çizimi değiştirirsen yeniden hazırlaman gerekir.';
  const n = a.pts.length;
  return { sec: belge.secim.length ? 'Sürükle: taşı · köşeden çek: boyutlandır · yuvarlak tutamak: çevir' : 'Tıkla ya da kutu çizerek seç · iki parmakla kaydır, kıstırarak yakınlaştır', kirp: 'Silinecek parçaya tıkla', yuvarla: 'Köşeye tıkla', text: 'Yazının sol alt köşesine tıkla',
    line: n ? 'Sonraki noktaya tıkla · ilk noktaya dönünce kapanır · Esc: açık bırak' : 'Başlangıç noktasına tıkla', rect: n ? 'Karşı köşeye tıkla ya da ölçü yaz, Tab, Enter' : 'İlk köşeye tıkla', circle: n ? 'Tıkla ya da çapı yaz, Enter' : 'Merkeze tıkla',
    slot: ['Kanalın bir ucuna tıkla', 'Öbür uca tıkla', 'Genişliği yaz ya da tıkla'][n], arc: ['Yayın başına tıkla', 'Yayın sonuna tıkla', 'Yayın geçeceği yere tıkla ya da yarıçapı yaz'][n] }[a.arac] ?? '';
}

// ---- fare ve mouse pad ----
const yer = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('wheel', (e) => {
  e.preventDefault(); const k = e.deltaMode === 1 ? 16 : 1; fare = yer(e);
  const teker = !MAC && !e.deltaX && e.wheelDeltaY && e.wheelDeltaY % 120 === 0; // Windows'ta fare tekerleği CAD'deki gibi yakınlaştırır
  if (e.ctrlKey || e.metaKey || teker) tuval.yakinlas(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * k)) * (e.ctrlKey && MAC ? 0.012 : 0.004)), fare); else tuval.kaydir(e.deltaX * k, e.deltaY * k);
  ustune();
}, { passive: false });
cv.addEventListener('pointerdown', (e) => {
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  $('sagTik').hidden = $('parcalar').hidden = true;
  fare = yer(e); ustune(); if (adim === 2 && !e.button && !bosluk && hz?.sekil.tut(tuval, fare)) { cv.setPointerCapture(e.pointerId); tut = { giris: true, yer: fare }; cv.style.cursor = 'grabbing'; tuval.ciz(); return; }
  if (adim === 4 && !e.button && !bosluk && yer_?.bas(tuval.dunya(fare))) { cv.setPointerCapture(e.pointerId); tut = { kopya: true, yer: fare }; tuval.ciz(); return; }
  if (e.button === 1 || ((bosluk || adim > 1) && !e.button)) { e.preventDefault(); cv.setPointerCapture(e.pointerId); tut = { kaydir: true, yer: fare, ilk: fare, tik: adim === 2 && !e.button && !bosluk, cok: e.shiftKey || e.metaKey || e.ctrlKey }; cv.style.cursor = 'grabbing'; return; }
  if (e.button) return; cv.setPointerCapture(e.pointerId);
  if (a.arac !== 'sec') { tut = { ciz: true, yer: fare, ilk: !a.pts.length }; tikla(); ustune(); tuval.ciz(); return; }
  const t = tutamak(), p = tuval.dunya(fare);
  if (t && uzak(t, fare) < 12) { const m = merkez(belge.secili()); tut = { don: 0, m, a0: Math.atan2(p[1] - m[1], p[0] - m[0]), once: belge.sekiller, yer: fare }; return; }
  const h = tutamaklar().find((k) => uzak(k.q, fare) < 9);
  if (h) { tut = { boyut: h, yer: fare, once: belge.sekiller }; return; }
  const s = vur(belge.sekiller, p, 9 / tuval.v.s); let sec = belge.secim;
  if (!s) sec = e.shiftKey ? sec : []; else if (e.shiftKey) sec = sec.includes(s.id) ? sec.filter((i) => i !== s.id) : [...sec, s.id]; else if (!sec.includes(s.id)) sec = [s.id];
  panel.not = ''; belge.sec(sec);
  if (!s) tut = { kutu: true, p, yer: fare, secim: sec };
  if (s && sec.includes(s.id)) tut = { tasi: true, p, yer: fare, once: belge.sekiller, b: topKutu(belge.secili()) };
});
cv.addEventListener('pointermove', (e) => {
  fare = yer(e);
  if (tut && !tut.ciz) {
    if (tut.giris) { if (uzak(fare, tut.yer) > 3) tut.oldu = true; if (tut.oldu) hz.sekil.surukle(tuval, fare); return; }
    if (tut.kopya) { if (uzak(fare, tut.yer) > 3) tut.oldu = true; if (tut.oldu) { yer_.surukle(tuval.dunya(fare)); cv.style.cursor = 'grabbing'; } return; }
    if (tut.kaydir) { if (tut.tik && uzak(fare, tut.ilk) < 4) return; tut.tik = false; tuval.kaydir(tut.yer[0] - fare[0], tut.yer[1] - fare[1]); tut.yer = fare; return; }
    if (!tut.oldu && uzak(fare, tut.yer) < 4) return;
    tut.oldu = true; if (tut.kutu) { tuval.ciz(); return; }
    if (tut.boyut) { boyutla(e.shiftKey); return; }
    const p = tuval.dunya(fare), k = new Set(belge.secim);
    if (tut.tasi) {
      const g = izgara(tuval.v.s), sn = (v, o) => Math.round((o + v) / g) * g - o, dx = sn(p[0] - tut.p[0], tut.b[0]), dy = sn(p[1] - tut.p[1], tut.b[1]);
      belge.onizle(tut.once.map((s) => (k.has(s.id) ? tasi(s, dx, dy) : s)));
    } else {
      let d = ((Math.atan2(p[1] - tut.m[1], p[0] - tut.m[0]) - tut.a0) * 180) / Math.PI; d = ((((d + 180) % 360) + 360) % 360) - 180; tut.don = e.shiftKey ? d : Math.round(d / 15) * 15;
      belge.onizle(tut.once.map((s) => (k.has(s.id) ? cevir(s, tut.don, tut.m) : s)));
    }
    return;
  }
  ustune(); cv.style.cursor = imlec(); tuval.ciz();
});
function boyutla(oranli) {
  const { i, j, b, serbest } = tut.boyut, g = izgara(tuval.v.s), en = b[2] - b[0], boy = b[3] - b[1], c = [i === 0 ? b[2] : b[0], j === 0 ? b[3] : b[1]], k = new Set(belge.secim);
  const p = tuval.dunya(fare).map((v) => (yakalaAcik ? Math.round(v / g) * g : v)), enAz = 0.5;
  let sx = i === 0.5 || en < 1e-6 ? 1 : Math.max(enAz / en, (i ? 1 : -1) * (p[0] - c[0]) / en), sy = j === 0.5 || boy < 1e-6 ? 1 : Math.max(enAz / boy, (j ? 1 : -1) * (p[1] - c[1]) / boy);
  if (i !== 0.5 && j !== 0.5 && (!serbest || oranli)) sx = sy = en >= boy ? sx : sy;
  belge.onizle(tut.once.map((s) => (k.has(s.id) ? olcekle(s, sx, sy, c) : s)));
}
function kutuSec(d) {
  const p = tuval.dunya(fare), k = [Math.min(p[0], d.p[0]), Math.min(p[1], d.p[1]), Math.max(p[0], d.p[0]), Math.max(p[1], d.p[1])], degen = fare[0] < d.yer[0], ic = (q) => q[0] >= k[0] && q[0] <= k[2] && q[1] >= k[1] && q[1] <= k[3];
  const kes = (u, v) => { let t0 = 0, t1 = 1; for (const x of [0, 1]) { const f = v[x] - u[x]; if (Math.abs(f) < 1e-12) { if (u[x] < k[x] || u[x] > k[x + 2]) return false; continue; } const m = (k[x] - u[x]) / f, n = (k[x + 2] - u[x]) / f; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n)); } return t0 <= t1; };
  const l = belge.sekiller.filter((s) => { const b = kutusu(s); return degen ? b[0] <= k[2] && b[2] >= k[0] && b[1] <= k[3] && b[3] >= k[1] && kont(s).some((c) => c.pts.some((q, i) => ic(q) || (i || c.closed ? kes(c.pts[(i || c.pts.length) - 1], q) : false))) : ic([b[0], b[1]]) && ic([b[2], b[3]]); });
  belge.sec([...new Set([...d.secim, ...l.map((s) => s.id)])]);
}
function birak(e) {
  const d = tut; tut = null; if (!d) return;
  if (d.giris) { hz.sekil.surukleBitti(!!e && d.oldu); cv.style.cursor = imlec(); return; }
  if (d.kopya) { yer_.birak(!!e && d.oldu); cv.style.cursor = imlec(); return; }
  if (d.kaydir) { if (e && d.tik) hz?.sekil.tikla(tuval, d.ilk, d.cok); cv.style.cursor = imlec(); return; }
  if (d.kutu) { if (e) fare = yer(e); if (e && d.oldu) kutuSec(d); else tuval.ciz(); return; }
  if (d.ciz) { if (e) fare = yer(e); if (e && d.ilk && uzak(fare, d.yer) > 12 && a.pts.length) { ustune(); tikla(); tuval.ciz(); } } else if (d.oldu) belge.degistir(belge.sekiller, belge.secim, d.once);
}
cv.addEventListener('pointerup', birak); cv.addEventListener('pointercancel', () => birak());
cv.addEventListener('pointerleave', () => { if (!tut) { fare = null; ustune(); tuval.ciz(); } });
cv.addEventListener('dblclick', () => { if (a.arac === 'line' && a.pts.length > 1) { a.cizgiBitir(); tuval.ciz(); } });
cv.addEventListener('contextmenu', (e) => {
  e.preventDefault(); if (adim > 1) return; if (a.pts.length) { a.cizgiBitir(); tuval.ciz(); return; } if (a.arac !== 'sec') return aracSec('sec');
  fare = yer(e); const s = vur(belge.sekiller, tuval.dunya(fare), 9 / tuval.v.s); if (s && !belge.secim.includes(s.id)) belge.sec([s.id]);
  const M = $('sagTik'); M.innerHTML = ''; for (const k of ['kes', 'kopyala', 'yapistir', 'cogalt', '', 'don', 'ax', 'ay', '', 'hepsi', 'sil']) { if (!k) { M.append(document.createElement('hr')); continue; } const [ad, tus, f, gerek] = KOMUT[k], d = document.createElement('button'); d.role = 'menuitem'; d.disabled = gerek === 'secim' ? !belge.secim.length : gerek === 'pano' ? !pano.length : false; d.innerHTML = `${k === 'hepsi' ? '<svg></svg>' : simge(k)}<span>${ad}</span><kbd>${tus}</kbd>`; d.onclick = () => { M.hidden = true; f(); }; M.append(d); }
  M.hidden = false; M.style.left = Math.min(e.clientX, innerWidth - M.offsetWidth - 6) + 'px'; M.style.top = Math.min(e.clientY, innerHeight - M.offsetHeight - 6) + 'px';
});

// ---- klavye ----
addEventListener('keydown', (e) => { me?.tus(e); }, true); // DUR her şeyden önce
addEventListener('keyup', (e) => me?.tusBirak(e), true);
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (tut && !tut.ciz) { e.preventDefault(); if (e.key === 'Escape' && tut.giris) { tut = null; hz.sekil.surukleBitti(false); return; } if (e.key === 'Escape' && tut.kopya) { tut = null; yer_.birak(false); return; } if (e.key === 'Escape') { if (tut.oldu && tut.once) belge.onizle(tut.once); tut = null; belge.sec(belge.secim); } return; } // sürüklerken yalnız Esc
  if (e.key === 'Escape' && document.querySelector('.acilir:not([hidden])')) { document.querySelectorAll('.acilir').forEach((d) => { d.hidden = true; }); return; }
  const k = e.key, l = k.toLowerCase(), alan = e.target.closest?.('input, textarea, select'), kom = MAC ? e.metaKey : e.ctrlKey, yap = (f) => { e.preventDefault(); f(); };
  if (kom && l === 's') return yap(() => { document.activeElement?.blur(); kaydet(e.shiftKey); });
  if (kom && l === 'o') return yap(ac);
  if (alan) return;
  if (kom && adim === 4 && l === 'z' && !e.shiftKey) return yap(() => yer_?.geriAl());
  if (kom && adim > 1 && !['n', '+', '=', '-', '0'].includes(l)) return;
  if (kom) {
    const o = [tuval.W / 2, tuval.H / 2];
    if (tut) return;
    if (l === 'z') yap(() => { a.sifirla(); if (e.shiftKey) belge.yinele(); else belge.geriAl(); }); else if (l === 'y') yap(() => belge.yinele()); else if (l === 'd') yap(() => belge.cogalt()); else if (l === 'n') yap(yeniCizim); else if (l === 'c' || l === 'x' || l === 'v') yap(KOMUT[{ c: 'kopyala', x: 'kes', v: 'yapistir' }[l]][2]);
    else if (l === 'a') yap(() => { aracSec('sec'); belge.sec(belge.sekiller.map((s) => s.id)); }); else if (k === '+' || k === '=') yap(() => tuval.yakinlas(1.25, o)); else if (k === '-') yap(() => tuval.yakinlas(0.8, o)); else if (k === '0') yap(sigdir);
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (adim === 4 && yer_?.tus(e)) { e.preventDefault(); return; }
  if (adim === 2 && (k === 'Backspace' || k === 'Delete') && hz?.sekil.sil()) { e.preventDefault(); return; }
  if (adim === 2 && k === 'Escape' && hz?.sekil.esc()) { e.preventDefault(); return; }
  if (adim > 1) { if (k === ' ' && !e.target.closest?.('button')) e.preventDefault(); return; }
  const n = a.pts.length, f = a.alanlar();
  if (n && /^[\d.,-]$/.test(k)) return yap(() => { a.yazilan[a.alanNo] = (a.yazilan[a.alanNo] || '') + k; tuval.ciz(); });
  if (n && k === 'Tab') return yap(() => { a.alanNo = (a.alanNo + (e.shiftKey ? f.length - 1 : 1)) % (f.length || 1); tuval.ciz(); });
  if (k === 'Backspace' || k === 'Delete') return yap(() => { if (!n) return belge.sil(); if (a.yazilan[a.alanNo]) a.yazilan[a.alanNo] = a.yazilan[a.alanNo].slice(0, -1); else { a.pts = a.pts.slice(0, -1); a.yazilan = []; a.alanNo = 0; } ustune(); tuval.ciz(); });
  if (k === 'Enter' && n) return yap(() => { if (a.arac === 'line' && !a.yazilan.some(Boolean)) a.cizgiBitir(); else if (yak) a.tikla(yak.p); ustune(); tuval.ciz(); });
  if (k === 'Escape') return yap(() => { if (n) { a.cizgiBitir(); tuval.ciz(); } else { if (tuval.yolu || tuval.hataOge.length) hz.gecersiz(); aracSec('sec'); belge.sec([]); } });
  if (k.startsWith('Arrow') && belge.secim.length && !tut) return yap(() => { const d = e.shiftKey ? 10 : 1; belge.seciliyi((s) => tasi(s, k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowDown' ? -d : k === 'ArrowUp' ? d : 0)); });
  if (tut) return;
  if (k === ' ') return yap(() => { bosluk = true; cv.style.cursor = 'grab'; });
  if (l === 'd') return aracSec('rect');
  for (const t in ARACLAR) if (ARACLAR[t][1].toLowerCase() === l) return aracSec(t);
});

addEventListener('keyup', (e) => { if (e.key === ' ') { bosluk = false; cv.style.cursor = imlec(); } });
addEventListener('blur', () => { bosluk = false; });

// ---- sürükle bırak ----
addEventListener('dragover', (e) => { e.preventDefault(); $('alan').classList.add('birak'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('alan').classList.remove('birak'); });
addEventListener('drop', async (e) => { e.preventDefault(); $('alan').classList.remove('birak'); for (const f of [...e.dataTransfer.files]) dosyaAc({ ad: f.name, yol: f.path, veri: await f.arrayBuffer() }); });

// ---- başlat ----
const KM = MAC ? '⌘' : 'Ctrl+', secili = (f) => () => { if (!belge.secim.length) return; const m = merkez(belge.secili()); belge.seciliyi((s) => f(s, m)); };
const kopyala = () => { if (belge.secim.length) pano = belge.secili(); secimDugmeleri(); };
// ad, kısayol, iş, neye bağlı
const KOMUT = {
  yeni: ['Yeni', KM + 'N', yeniCizim], ac: ['Aç', KM + 'O', ac], kaydet: ['Kaydet', KM + 'S', () => kaydet()],
  geri: ['Geri al', KM + 'Z', () => { a.sifirla(); belge.geriAl(); }], yinele: ['Yinele', MAC ? '⇧⌘Z' : 'Ctrl+Y', () => belge.yinele()],
  kes: ['Kes', KM + 'X', () => { kopyala(); belge.sil(); }, 'secim'], kopyala: ['Kopyala', KM + 'C', kopyala, 'secim'],
  yapistir: ['Yapıştır', KM + 'V', () => { if (!pano.length) return; aracSec('sec'); pano = pano.map((s) => tasi(s, 10, -10)); belge.ekle(pano); }, 'pano'],
  cogalt: ['Çoğalt', KM + 'D', () => belge.cogalt(), 'secim'], sil: ['Sil', MAC ? '⌫' : 'Del', () => belge.sil(), 'secim'],
  don: ['90° çevir', '', secili((s, m) => cevir(s, 90, m)), 'secim'], ax: ['Sağ-sol aynala', '', secili((s, m) => aynala(s, 'x', m)), 'secim'], ay: ['Üst-alt aynala', '', secili((s, m) => aynala(s, 'y', m)), 'secim'],
  yakin: ['Yakınlaştır', KM + '+', () => tuval.yakinlas(1.25, [tuval.W / 2, tuval.H / 2])], uzak: ['Uzaklaştır', KM + '-', () => tuval.yakinlas(0.8, [tuval.W / 2, tuval.H / 2])], sigdir: ['Ekrana sığdır', KM + '0', sigdir],
  hepsi: ['Tümünü seç', KM + 'A', () => belge.sec(belge.sekiller.map((s) => s.id))],
};
function secimDugmeleri() { document.querySelectorAll('#ust [data-gerek]').forEach((d) => { d.disabled = adim > 1 || (d.dataset.gerek === 'secim' ? !belge.secim.length : !pano.length); }); $('geri').disabled = adim > 1 || !belge.geriVar; $('yinele').disabled = adim > 1 || !belge.ileriVar; }
// Simgeli düğme; üstüne gelince adı ve kısayolu görünür
function dugme(el, ad, isim, tus, f) { el.classList.add('simge'); el.innerHTML = simge(ad); el.setAttribute('aria-label', isim); el.dataset.ad = isim; el.dataset.tus = tus; el.onclick = () => { el.blur(); f(); }; return el; }
for (const k of ['yeni', 'ac', 'kaydet', '', 'geri', 'yinele', '', 'kes', 'kopyala', 'yapistir', 'cogalt', 'sil', '', 'don', 'ax', 'ay', '', 'yakin', 'uzak', 'sigdir']) {
  if (!k) { const h = document.createElement('i'); $('ust').append(h); continue; }
  const [ad, tus, f, gerek] = KOMUT[k], d = dugme(document.createElement('button'), k, ad, tus, f); d.id = k; if (gerek) { d.dataset.gerek = gerek; d.dataset.i = k; } $('ust').append(d);
}
$('ust').insertAdjacentHTML('beforeend', `<span id="dosyaAdi"></span><button id="receteler">${simge('recete')}Reçeteler</button><button id="ayarlar">${simge('makine')}Ayarlar</button><button id="dur" class="dur" hidden>DUR</button>`);
ADIMLAR.forEach(([ad, n], i) => { const b = document.createElement('button'); b.innerHTML = `<b>${i + 1}</b>${ad}`; b.dataset.git = n; b.onclick = () => { b.blur(); adimSec(n); }; $('adimlar').append(b); });
document.body.dataset.adim = 1; $('adimlar').firstChild.setAttribute('aria-current', 'step'); $('kesimeGec').onclick = () => adimSec(2); $('yerleseGec').onclick = () => adimSec(4);
for (const [t, [ad, tus]] of Object.entries(ARACLAR)) { const d = dugme(document.createElement('button'), t, ad, tus, () => { adimSec(1); aracSec(t); }); d.dataset.arac = t; $(['kirp', 'yuvarla'].includes(t) ? 'duzen' : 'araclar').append(d); }
for (const t in PARCALAR) { const b = document.createElement('button'); b.innerHTML = simge(t) + `<span>${PARCALAR[t][0]}</span>`; b.onclick = () => parca(t); $('parcalar').append(b); }
dugme($('parcaDugme'), 'parca', 'Hazır parçalar', '', () => { const p = $('parcalar'), r = $('parcaDugme').getBoundingClientRect(); p.hidden = !p.hidden; p.style.left = r.right + 6 + 'px'; p.style.top = r.top + 'px'; });
const anahtar = (el, ad, isim, oku, yaz) => { const c = () => { el.classList.toggle('acikDugme', oku()); el.setAttribute('aria-pressed', oku()); }; el.innerHTML = simge(ad) + isim; el.onclick = () => { el.blur(); yaz(!oku()); c(); ustune(); tuval.ciz(); }; c(); };
anahtar($('izgara'), 'izgara', 'Izgara', () => tuval.izgaraAcik, (v) => { tuval.izgaraAcik = v; }); {
  const b = $('izgaraBoy'); b.innerHTML = '<option value="0">Otomatik</option>' + IZGARALAR.map((g) => `<option value="${g}">${String(g).replace('.', ',')} mm</option>`).join('');
  b.value = izgaraSec(Number(localStorage.getItem('izgara')) || 0);
  b.onchange = () => { localStorage.setItem('izgara', izgaraSec(Number(b.value))); b.blur(); if (!tuval.izgaraAcik) $('izgara').click(); tuval.ciz(); };
}
anahtar($('yakalaD'), 'yakala', 'Yakala', () => yakalaAcik, (v) => { yakalaAcik = v; });
let etiketT = 0; const E = $('etiket');
addEventListener('pointerover', (e) => { const b = e.target.closest?.('[data-ad]'); clearTimeout(etiketT); E.hidden = true; if (b) etiketT = setTimeout(() => { E.innerHTML = kacis(b.dataset.ad) + (b.dataset.tus ? `<kbd>${b.dataset.tus}</kbd>` : ''); E.hidden = false; const r = b.getBoundingClientRect(), sol = b.closest('#sol'); E.style.left = (sol ? r.right + 8 : Math.max(6, r.left)) + 'px'; E.style.top = (sol ? r.top + 6 : r.bottom + 6) + 'px'; }, 350); });
addEventListener('pointerdown', (e) => { clearTimeout(etiketT); E.hidden = true; if (!e.target.closest('.acilir, #parcaDugme')) document.querySelectorAll('.acilir').forEach((d) => { d.hidden = true; }); }, true);
for (const [o, k] of [['copy', 'kopyala'], ['cut', 'kes'], ['paste', 'yapistir']]) document.addEventListener(o, (e) => { if (e.target.closest?.('input, textarea') || document.querySelector('dialog[open]')) return; e.preventDefault(); KOMUT[k][2](); }); // menüden seçilince
belge.addEventListener('secim-degisti', secimDugmeleri);
belge.addEventListener('belge-degisti', () => { SP = yakalamaNoktalari(belge.sekiller); baslik(); oto(); ustune(); });
for (const o of ['yerlesim-degisti', 'yerlesim-isaret']) belge.addEventListener(o, () => { baslik(); oto(); });

// Makinenin X Y alanı: bağlıyken karttan, değilse son bağlanılandan
function masaBoyu() { const E = me?.m.eksen; if (E?.x && E?.y) { const m = [E.x.max - E.x.min, E.y.max - E.y.min]; localStorage.setItem('masaBoyu', JSON.stringify(m)); return m; } try { const m = JSON.parse(localStorage.getItem('masaBoyu')); return Array.isArray(m) && m.every((v) => v > 0) ? m : null; } catch { return null; } }

(async () => {
  try {
    dinle($('sag')); yaziTipi(await (await fetch('varlik/DejaVuSans-Bold.ttf')).arrayBuffer(), window.ClipperLib);
    let sonKorunuyor = true;
    const oku = async (ad, f, yoksa) => {
      try { const m = await pk.oku(ad); return m === null ? yoksa() : f(JSON.parse(m)); } catch (e) {
        try { bildir(`Okunamayan kayıt kenara alındı: ${await pk.bozuk(ad)}`, true); } catch (h) { if (ad === 'son') sonKorunuyor = false; bildir(`Kayıt okunamadı (${ad}): ${h.message}` + (ad === 'son' ? '. Otomatik kayıt kapalı, çizimi elle kaydet.' : ''), true); }
        return yoksa();
      }
    };
    const ayar = await oku('ayar', ayarOku, hazirAyar), receteler = await oku('receteler', recetelerOku, hazirReceteler), son = await oku('son', belgeOku, () => null), gler = await oku('gcodelar', GDepo.oku, () => []), artiklar = await oku('artiklar', artikOku, () => []);
    if (son) belge.yukle(son, son.dosya ?? null, !!son.kirli);
    kayitAcik = sonKorunuyor;
    hz = new Hazirlik({ kok: $('kesimPanel'), belge, tuval, pk, ayar, receteler, bildir, makineye: () => adimSec(3) });
    me = new MakineEkrani({ kok: $('makinePanel'), dur: $('dur'), uyari: $('uyari'), pencere: $('pencere'), makine: new Makine({ ag: pk.ag }), belge, tuval, bildir, hz: () => hz, uyanik: pk.uyanik, surum: pk.surum, gdepo: new GDepo(gler, (t) => pk.yaz('gcodelar', t), (e) => bildir('Son dosyalar saklanamadı: ' + e.message, true)), gcodeSec: async () => { const d = await pk.ac('gcode'); return d && { ad: d.ad, metin: new TextDecoder().decode(d.veri) }; } }); hz.degisince = () => me.guncelle();
    yer_ = me.yer = new YerlesimEkrani({ kok: $('yerlesimPanel'), belge, tuval, pk, raf: new Raf(artiklar, (t) => pk.yaz('artiklar', t)), hz, bildir, kesime: () => adimSec(2), yerlesime: () => adimSec(4), sor: (...q) => me.sor(...q), masa: masaBoyu, ekle: async () => { const s = belge.surum; await ac(); if (belge.surum !== s && !/class="kotu"/.test(panel.not)) adimSec(4); } });
    $('receteler').onclick = () => hz.recetePenceresi($('pencere')); $('ayarlar').onclick = () => hz.ayarPenceresi($('pencere'));
    baslik(); aracSec('sec'); tuval.boyut(); tuval.sigdir();
    if (!ayar.kose) hz.ayarPenceresi($('pencere'), true);
    window.plazma = { belge, tuval, araclar: a, hz, me, yer: yer_, adimSec, menu, hazir: true }; // denemeler buradan okur
  } catch (e) { bildir('Program başlatılamadı: ' + e.message, true); }
})();
function menu(m) {
  if (tut && !tut.ciz) return; const yaziAlani = document.activeElement?.matches('input, textarea');
  if ((m === 'geri' || m === 'yinele') && yaziAlani) { document.execCommand(m === 'geri' ? 'undo' : 'redo'); return; }
  if (document.querySelector('dialog[open]') || (adim > 1 && (m === 'geri' || m === 'yinele'))) return;
  ({ yeni: yeniCizim, ac, kaydet: () => kaydet(), farkli: () => kaydet(true), geri: () => { a.sifirla(); belge.geriAl(); }, yinele: () => belge.yinele() })[m]?.();
}
pk.menu(menu);
