// Sağ panelin üst bölümü: seçili şeklin ölçüleri, araç seçenekleri, dosya notu
import { kutusu, kont } from '../belge.js';
import { silmeyiKaldir } from '../sekilayar.js';
import { tasi } from '../geo/sekil.js';
import { cevir, merkez, olcekle, serbestMi, oranKorunur, enBoy, boyutla, tamKutu, OVAL } from '../geo/duzenle.js';
import { eksikHarfler } from '../geo/yazi.js';
import { ARACLAR, CIZIM } from './araclar.js';
import { kisa } from './tuval.js';
import { beklet } from './ertele.js';

export const kacis = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const sayiOku = (s) => { const t = String(s).trim().replace(',', '.'); return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN; };
const ALAN = {
  rect: { w: 'En', h: 'Boy', r: 'Köşe yarıçapı' }, circle: { d: 'Çap' }, arc: { r: 'Yarıçap' }, text: { metin: 'Yazı', h: 'Harf boyu' },
  flans: { D: 'Dış çap', d: 'İç çap', n: 'Delik adedi', hd: 'Delik çapı', pcd: 'Delik ekseni çapı' }, plaka: { w: 'En', h: 'Boy', r: 'Köşe yarıçapı', hd: 'Delik çapı', off: 'Kenardan delik' },
  berkitme: { w: 'En', h: 'Boy', c: 'Köşe kesme' }, kosebent: { w: 'En', h: 'Boy', t: 'Kol genişliği' },
};
const SIFIR_OLUR = { rect: ['r'], flans: ['d', 'hd', 'n'], plaka: ['r', 'hd'], berkitme: ['c'] };

export function olcuDenetle(s) {
  for (const k of Object.keys(ALAN[s.type] ?? {})) if (k !== 'metin' && !(Number.isFinite(s[k]) && (s[k] > 0 || (s[k] === 0 && SIFIR_OLUR[s.type]?.includes(k))))) return ALAN[s.type][k] + ' sıfırdan büyük olmalı';
  if (s.type === 'kosebent' && (s.t >= s.w || s.t >= s.h)) return 'Kol genişliği enden ve boydan küçük olmalı';
  if (s.type === 'berkitme' && (s.c >= s.w || s.c >= s.h)) return 'Köşe kesme enden ve boydan küçük olmalı';
  if (s.type === 'text' && !s.metin.trim()) return 'Yazı boş olamaz';
  const e = s.type === 'text' ? eksikHarfler(s.metin) : [];
  return e.length ? 'Yazı tipinde yok: ' + e.join(' ') : null;
}

export class Panel {
  not = '';
  // En boy oranını koru: her şekil türü için ayrı hatırlanır; birden çok şekilde 'grup'
  #koru = (() => { try { const v = JSON.parse(localStorage.getItem('oranKoru')); return v && typeof v === 'object' ? v : {}; } catch { return {}; } })();
  korunur(q) { if (q.length > 1) return !q.every(serbestMi) || (this.#koru.grup ?? q.some((s) => this.korunur([s]))); return !!q[0] && (this.#koru[q[0].type] ?? oranKorunur(q[0])); }
  #koruYaz(q, v) { this.#koru[q.length > 1 ? 'grup' : q[0].type] = v; localStorage.setItem('oranKoru', JSON.stringify(this.#koru)); this.goster(); this.ciz(); }
  constructor(kok, belge, araclar, ciz) { this.kok = kok; this.belge = belge; this.a = araclar; this.ciz = ciz; belge.addEventListener('secim-degisti', () => this.goster()); }
  odakla() { const i = this.kok.querySelector('input'); if (i) { i.focus(); i.select?.(); } }
  // Ölçü alanından gelen değişiklikte odak daha yer değiştirmemiştir: önce o bitsin, sonra çizilsin, odak geri verilsin
  goster = () => {
    if (this.ertele) { if (this.ertele === 1) { this.ertele = 2; setTimeout(() => { this.ertele = 0; this.goster(); }); } return; }
    if (beklet(this.goster)) return;
    const o = this.kok.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    this.#yaz(); if (o) this.kok.querySelector(`[data-k="${o}"]`)?.focus();
  };
  #yaz() {
    const K = this.kok, q = this.belge.secili(), a = this.a.arac;
    if (a === 'yuvarla') {
      K.innerHTML = this.not + `<h3>Köşe yuvarla</h3><label class="f">Yarıçap<input id="yaricap" inputmode="decimal" value="${kisa(this.a.yaricap)}"></label><p class="acik">Yuvarlanacak köşeye tıkla.</p>`;
      const i = K.querySelector('#yaricap'); i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
      i.onchange = () => { const v = sayiOku(i.value); if (v > 0) this.a.yaricap = v; else i.value = kisa(this.a.yaricap); this.ciz(); };
      return;
    }
    if (a === 'kirp') { K.innerHTML = this.not + '<h3>Kırp</h3><p>Silinecek parçanın üstüne gel, kırmızı olunca tıkla.</p>'; return; }
    if (!q.length) { K.innerHTML = this.not || (CIZIM.includes(a) || a === 'text' ? `<h3>${ARACLAR[a][0]}</h3><p>Tıkla, götür, tıkla. Ölçüyü çizerken yazabilirsin: <b>120</b>, Tab, <b>80</b>, Enter.</p>` : '<h3>Başlamak için</h3><p>Soldan bir hazır parça seç, bir çizim aracına bas ya da DXF / SVG dosyasını buraya sürükle.</p><p>Ölçüyü çizerken yazabilirsin: <b>120</b>, Tab, <b>80</b>, Enter.</p>'); this.#notBagla(); return; }
    const b = tamKutu(q), tek = q.length === 1 ? q[0] : null, alan = (k, ad, v) => `<label class="f">${ad}<input data-k="${k}" ${k === 'metin' ? 'class="genis"' : 'inputmode="decimal"'} value="${kacis(typeof v === 'number' ? kisa(v) : v)}"></label>`;
    let h = this.not + `<h3>${tek ? 'Ölçüler (mm)' : q.length + ' şekil seçili'}</h3>`;
    const m = tek ? enBoy(tek) : [b[2] - b[0], b[3] - b[1]], egik = !tek && !q.every(serbestMi), oval = !!tek && OVAL(tek);
    if (tek?.type === 'text') h += alan('metin', 'Yazı', tek.metin);
    ['En', 'Boy'].forEach((ad, n) => { if (m[n] > 1e-6) h += alan(n ? '@boy' : '@en', ad, m[n]); });
    if (m[0] > 1e-6 && m[1] > 1e-6) h += `<label class="onay"${egik ? ' title="Eğik duran şekil var, oran korunur"' : ''}><input type="checkbox" id="oranKoru"${this.korunur(q) ? ' checked' : ''}${egik ? ' disabled' : ''}> En boy oranını koru</label>`;
    if (tek) for (const [k, ad] of Object.entries(ALAN[tek.type] ?? {})) if (ad !== 'En' && ad !== 'Boy' && k !== 'metin' && !(oval && 'dDr'.includes(k) && (tek.type !== 'flans' || k === 'D'))) h += alan(k, ad + (oval && tek.type === 'flans' && (k === 'd' || k === 'pcd') ? ' (en)' : ''), tek[k]);
    h += '<h3>Yer (sol alt köşe)</h3>' + alan('@0', 'X', b[0]) + alan('@1', 'Y', b[1]) + `<p class="acik">Toplam ${kisa(b[2] - b[0])} × ${kisa(b[3] - b[1])}</p>`;
    h += alan('@aci', tek && 'x' in tek ? 'Açı°' : 'Çevir°', tek && 'x' in tek ? kisa(tek.aci || 0) : 0);
    h += '<p id="olcuHata" class="kotu" role="alert"></p>';
    K.innerHTML = h; this.#notBagla();
    const kr = K.querySelector('#oranKoru'); if (kr) kr.onchange = () => this.#koruYaz(q, kr.checked);
    K.querySelectorAll('input[data-k]').forEach((i) => {
      i.onfocus = () => i.select();
      i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
      i.onchange = () => { this.ertele = 1; this.#degisti(i, tek, b); if (this.ertele === 1) this.ertele = 0; };
    });
  }
  #degisti(i, tek, b) {
    const k = i.dataset.k, hata = (m) => { i.classList.add('yanlis'); this.kok.querySelector('#olcuHata').textContent = m; };
    const v = k === 'metin' ? i.value : sayiOku(i.value);
    if (k !== 'metin' && !Number.isFinite(v)) return hata('Sayı yaz');
    if (k === '@aci') { const c = merkez(this.belge.secili()), d = v - (tek && 'x' in tek ? tek.aci || 0 : 0); return d ? this.belge.seciliyi((s) => cevir(s, d, c)) : undefined; }
    if (k === '@en' || k === '@boy') {
      const n = k === '@en' ? 0 : 1, q = this.belge.secili(), koru = this.korunur(q); if (!(v > 0)) return hata((n ? 'Boy' : 'En') + ' sıfırdan büyük olmalı');
      if (tek) { const y = boyutla(tek, n, v, koru), m = olcuDenetle(y); return m ? hata(m) : this.belge.seciliyi(() => y); }
      const o = v / (b[n + 2] - b[n]); return this.belge.seciliyi((s) => olcekle(s, koru || !n ? o : 1, koru || n ? o : 1, [b[0], b[1]]));
    }
    if (k[0] === '@') { const d = v - b[+k[1]]; return this.belge.seciliyi((s) => tasi(s, k === '@0' ? d : 0, k === '@1' ? d : 0)); }
    let y = { ...tek, [k]: k === 'n' ? Math.min(60, Math.round(v)) : v };
    const m = olcuDenetle(y); if (m) return hata(m);
    const n = kutusu(y); if (!Number.isFinite(n[0])) return hata('Bu ölçüyle şekil çizilemiyor');
    if (k === 'metin' || kont(y).length !== kont(tek).length) y = silmeyiKaldir(y);
    this.belge.seciliyi(() => y);
  }
  #notBagla() { this.kok.querySelectorAll('[data-not]').forEach((d) => { d.onclick = () => this.notIs?.(d.dataset.not); }); }
}
