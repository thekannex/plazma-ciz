// Çizim: şekiller, seçim, geri al. Şekiller değiştirilmez, yenisiyle değiştirilir; geçmiş bu yüzden ucuzdur.
import { konturlar, tasi, kutu } from './geo/sekil.js';
import { kesimOku } from './kesimayar.js';
import { ozOku } from './sekilayar.js';
import { yerlesimOku } from './yerlesim.js';

const bellek = new WeakMap();
export function kont(s) { let k = bellek.get(s); if (!k) bellek.set(s, (k = konturlar(s))); return k; }
const kutuBellek = new WeakMap();
export function kutusu(s) { let k = kutuBellek.get(s); if (!k) kutuBellek.set(s, (k = kutu(kont(s)))); return k; }
export function topKutu(l) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const s of l) { const k = kutusu(s); b[0] = Math.min(b[0], k[0]); b[1] = Math.min(b[1], k[1]); b[2] = Math.max(b[2], k[2]); b[3] = Math.max(b[3], k[3]); } return b; }

export function belgeOku(v) {
  if (v?.surum !== 1 || !Array.isArray(v.sekiller)) throw new Error('Bu dosya bu programın çizimi değil');
  const gor = new Set();
  for (const s of v.sekiller) {
    if (!Number.isInteger(s.id) || gor.has(s.id)) throw new Error('Çizim dosyası bozuk');
    gor.add(s.id);
    ozOku(s.oz);
    if (!konturlar(s).every((k) => k.pts.length && k.pts.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])))) throw new Error('Çizim dosyası bozuk');
  }
  kesimOku(v.kesim); yerlesimOku(v.yerlesim);
  return v;
}

export class Belge extends EventTarget {
  sekiller = []; secim = []; receteId = null; kesim = {}; yerlesim = null; kilit = false; surum = 0; yol = null; kirli = false;
  #geri = []; #ileri = [];
  #haber(ad) { this.dispatchEvent(new Event(ad)); }
  // Kesim sürerken çizim değişmez
  #kapali() { if (this.kilit) this.#haber('kilitli'); return this.kilit; }
  yeniId() { return this.sekiller.reduce((m, s) => Math.max(m, s.id), 0) + 1; }
  json() { return { surum: 1, sekiller: this.sekiller, receteId: this.receteId, ...(Object.keys(this.kesim).length ? { kesim: this.kesim } : {}), ...(this.yerlesim ? { yerlesim: this.yerlesim } : {}) }; }
  yukle(v, yol = null, kirli = false) { if (this.#kapali()) return; this.sekiller = v.sekiller; this.receteId = v.receteId ?? this.receteId; this.kesim = kesimOku(v.kesim); this.yerlesim = yerlesimOku(v.yerlesim); this.secim = []; this.#geri = []; this.#ileri = []; this.yol = yol; this.surum++; this.kirli = kirli; this.#haber('belge-degisti'); this.#haber('secim-degisti'); }
  // once: sürükleme başlamadan önceki hâl (önizleme sırasında sekiller değişmişti)
  degistir(yeni, secim = this.secim, once = this.sekiller) {
    if (this.#kapali()) return;
    this.#geri.push(once); if (this.#geri.length > 200) this.#geri.shift();
    this.#ileri = [];
    this.#uygula(yeni, secim);
  }
  #uygula(yeni, secim) {
    this.sekiller = yeni; const var_ = new Set(yeni.map((s) => s.id)); this.secim = secim.filter((i) => var_.has(i));
    this.surum++; this.kirli = true; this.#haber('belge-degisti'); this.#haber('secim-degisti');
  }
  onizle(yeni) { if (this.#kapali()) return; this.sekiller = yeni; this.#haber('onizleme'); }
  geriAl() { if (!this.#kapali() && this.#geri.length) { this.#ileri.push(this.sekiller); this.#uygula(this.#geri.pop(), this.secim); } }
  yinele() { if (!this.#kapali() && this.#ileri.length) { this.#geri.push(this.sekiller); this.#uygula(this.#ileri.pop(), this.secim); } }
  get geriVar() { return this.#geri.length > 0; }
  get ileriVar() { return this.#ileri.length > 0; }
  sec(l) { this.secim = l; this.#haber('secim-degisti'); }
  secili() { const k = new Set(this.secim); return this.sekiller.filter((s) => k.has(s.id)); }
  receteSec(id) { if (this.#kapali()) return; this.receteId = id; this.kesim = {}; this.surum++; this.kirli = true; this.#haber('belge-degisti'); }
  kesimAyarla(d) { if (this.#kapali()) return; this.kesim = { ...d }; this.surum++; this.kirli = true; this.#haber('belge-degisti'); }
  yerlesimAyarla(y) { if (this.#kapali()) return; this.yerlesim = y; this.surum++; this.kirli = true; this.#haber('yerlesim-degisti'); }
  // Kesim bitti işareti: çizim kilitliyken de yazılır
  yerlesimIsaretle(y) { this.yerlesim = y; this.surum++; this.kirli = true; this.#haber('yerlesim-isaret'); }
  ekle(l) { let id = this.yeniId(); const y = l.map((s) => ({ ...s, id: id++ })); this.degistir([...this.sekiller, ...y], y.map((s) => s.id)); return y; }
  seciliyi(f) { const k = new Set(this.secim); this.degistir(this.sekiller.map((s) => (k.has(s.id) ? f(s) : s))); }
  sil() { const k = new Set(this.secim); if (k.size) this.degistir(this.sekiller.filter((s) => !k.has(s.id)), []); }
  cogalt() { const q = this.secili(); if (!q.length) return; const b = topKutu(q); this.ekle(q.map((s) => tasi(s, b[2] - b[0] + 10, 0))); }
}
