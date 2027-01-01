// Artık rafı: elde kalan sac parçaları. Bu bilgisayarda, artiklar.json içinde durur.
// Artık = { id, ad, malzeme, kalinlik, halka: [[x,y]…], nokta, tarih, dolu? }. dolu: yarım kalan sacın kesilmiş yerleri. nokta: sıfır, sacın köşesi değil halkanın ilk noktası (torçla ölçülen ya da eğri kenarlı artık)
import { kutu, alan } from './geo/sekil.js';
import { coz } from './geo/analiz.js';
import { halkaMi, doluMu, rafBicimi } from './yerlesim.js';

const metin = (v, n) => String(v ?? '').trim().slice(0, n), kalin = (v) => (Number.isFinite(v) && v > 0 && v < 200 ? v : null);
export const artikBoyu = (a) => { const b = kutu([{ pts: a.halka }]); return [b[2] - b[0], b[3] - b[1]]; };
export function artikOku(v) {
  if (!Array.isArray(v)) throw new Error('Artık listesi bozuk'); const g = new Set();
  return v.map((a) => { if (!a || typeof a.id !== 'string' || g.has(a.id) || !halkaMi(a.halka) || (a.dolu && !doluMu(a.dolu))) throw new Error('Artık listesi bozuk'); g.add(a.id); return { id: a.id, ad: metin(a.ad, 60) || 'Artık', malzeme: metin(a.malzeme, 40), kalinlik: kalin(a.kalinlik), halka: a.halka, nokta: !!a.nokta, tarih: metin(a.tarih, 30), ...(a.dolu?.length ? { dolu: a.dolu } : {}) }; });
}
// Torçla ölçülen köşeler kesişmeyen, alanı olan bir çokgen mi. → hata metni ya da null
export function halkaHatasi(pts) {
  if (pts.length < 3) return 'En az 3 köşe gerekir'; if (alan(pts) < 400) return 'Bu noktalar bir sac parçası oluşturmuyor';
  const c = coz([{ id: 1, type: 'path', pts, closed: true }]); return c.acik.length || c.cakisan.length ? 'Kenarlar birbirini kesiyor. Köşeleri sırayla, sacın çevresini dolaşarak ver.' : null;
}

export class Raf extends EventTarget {
  constructor(liste, yaz) { super(); this.liste = liste; this.yaz = yaz; }
  bul(id) { return this.liste.find((a) => a.id === id) ?? null; }
  // Önce diske yazılır: yazılamazsa liste değişmez
  async #yeni(l) { await this.yaz(JSON.stringify(l)); this.liste = l; this.dispatchEvent(new Event('change')); }
  #id() { let i = Date.now(); while (this.bul('a' + i)) i++; return 'a' + i; }
  async ekle({ ad, malzeme = '', kalinlik = null, halka, nokta = false, dolu = null }) { const a = { id: this.#id(), ad: metin(ad, 60) || 'Artık', malzeme: metin(malzeme, 40), kalinlik: kalin(kalinlik), halka, nokta, tarih: new Date().toISOString(), ...(dolu?.length ? { dolu } : {}) }; if (!halkaMi(halka) || (dolu && !doluMu(dolu))) throw new Error('Artığın şekli bozuk'); await this.#yeni([a, ...this.liste]); return a; }
  sil(id) { return this.bul(id) ? this.#yeni(this.liste.filter((a) => a.id !== id)) : Promise.resolve(); }
  duzelt(id, d) { return this.#yeni(this.liste.map((a) => (a.id === id ? { ...a, ad: metin(d.ad, 60) || a.ad, malzeme: metin(d.malzeme, 40), kalinlik: kalin(d.kalinlik) } : a))); }
  // Eski programın listesi (plazma-remnants.json) kopyalanır, aslına dokunulmaz. Daha önce alınanlar atlanır. → alınan sayısı
  async iceAl(eski) {
    if (!Array.isArray(eski)) throw new Error('Bu dosya eski programın artık listesi değil'); const y = [], var_ = new Set(this.liste.map((a) => a.id));
    for (const e of eski) { const id = 'eski-' + metin(e?.id, 40), h = e?.points?.map?.((p) => [Number(p?.[0]), Number(p?.[1])]); if (var_.has(id) || !halkaMi(h) || halkaHatasi(h)) continue; var_.add(id); y.push({ id, ad: metin(e.name, 60) || 'Artık', malzeme: '', kalinlik: null, ...olculen(h), tarih: Number.isFinite(e.created) ? new Date(e.created).toISOString() : '' }); }
    if (y.length) await this.#yeni([...y, ...this.liste]); return y.length;
  }
}
// Torçla ölçülen: ilk nokta (0,0) ve sıfır olarak kalır
export const olculen = (pts) => ({ halka: pts.map((p) => [Math.round((p[0] - pts[0][0]) * 1000) / 1000 || 0, Math.round((p[1] - pts[0][1]) * 1000) / 1000 || 0]), nokta: true });
export { rafBicimi };
