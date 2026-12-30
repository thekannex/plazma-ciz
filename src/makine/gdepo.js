// Son G-code'lar: açılan dosyalar ve kesilen çizimler metniyle saklanır; defterden aynısı yeniden kesilebilsin.
import { anahtar } from './dosyaayar.js';
export const EN_COK = 20, EN_BUYUK = 16e6; // toplam karakter
export class GDepo {
  #sira = Promise.resolve();
  // yaz: (metin) → söz; hata: kaydedilemedi
  constructor(liste = [], yaz = async () => {}, hata = () => {}) { this.l = liste; this.yaz = yaz; this.hata = hata; }
  static oku(v) { if (!Array.isArray(v)) throw new Error('Son dosyalar bozuk'); return v.filter((k) => typeof k?.ad === 'string' && typeof k.metin === 'string' && typeof k.key === 'string'); }
  // En yeni başta
  get liste() { return this.l; }
  al(key) { return this.l.find((k) => k.key === key) ?? null; }
  // kaynak: kart | bilgisayar | cizim. edits verilmezse eskisi kalır
  ekle({ ad, metin, kaynak, edits }) {
    const key = anahtar(ad, metin), eski = this.al(key), k = { key, ad, metin, kaynak: eski?.kaynak ?? kaynak, t: Date.now(), edits: edits ?? eski?.edits ?? {} };
    this.l = [k, ...this.l.filter((q) => q !== eski)].slice(0, EN_COK); let n = 0; this.l = this.l.filter((q) => (n += q.metin.length) <= EN_BUYUK); this.#kaydet(); return k;
  }
  ayar(key, edits) { const k = this.al(key); if (k) { k.edits = edits; this.#kaydet(); } }
  #kaydet() { const m = JSON.stringify(this.l); this.#sira = this.#sira.then(() => this.yaz(m)).catch((e) => this.hata(e)); }
}
