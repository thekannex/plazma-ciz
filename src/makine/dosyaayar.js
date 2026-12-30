// Hazır G-code dosyasının kesim ayarları. Bulma ve yazma tabletin params.js'inde; düzenleme kuralları tabletle aynı (testle denetlenir).
// edits: { <tür>: { '<dosyadaki değer>': yeni }, cutFeedPercent? }
import { PARAM_KINDS, PARAM_LABELS, findParams, applyParams, withMachineHeadOffset, formatNumber } from './tablet/gcode/params.js';

export const BIRIM = { safeZ: 'mm', probeFeed: 'mm/dk', headOffset: 'mm', pierceZ: 'mm', pierceDelay: 'sn', cutZ: 'mm', cutFeed: 'mm/dk' };
const AD = { ...PARAM_LABELS, pierceDelay: 'Delme süresi' }, SIRA = ['cutFeed', 'cutZ', 'pierceZ', 'pierceDelay', 'safeZ', 'headOffset', 'probeFeed'];
const var_ = (o, k) => Object.prototype.hasOwnProperty.call(o ?? {}, k), yuzde = (e) => (typeof e?.cutFeedPercent === 'number' ? e.cutFeedPercent : null);
const taban = (tur, v, e) => (tur === 'cutFeed' && yuzde(e) !== null ? Math.round((v * yuzde(e)) / 100) : v);
export const simdiki = (tur, v, e) => (var_(e?.[tur], String(v)) ? Number(e[tur][String(v)]) : taban(tur, v, e));
// null ya da kullanıcıya gösterilecek hata
export function degerHatasi(tur, n) {
  if (!Number.isFinite(n)) return `${AD[tur]}: sayı yaz`; if (tur === 'pierceDelay') return n >= 0 ? null : 'Delme süresi eksi olamaz';
  if (tur === 'headOffset') return n <= 0 ? null : 'Kafa ofseti artı olamaz: torç saca değer (örnek: -2)'; return n > 0 ? null : `${AD[tur]} sıfırdan büyük olmalı`;
}
export function ayarYaz(e, tur, v, yeni) {
  const o = { ...e }, t = { ...(o[tur] ?? {}) }; if (yeni === taban(tur, v, e)) delete t[String(v)]; else t[String(v)] = yeni;
  if (Object.keys(t).length) o[tur] = t; else delete o[tur]; return o;
}
// null ya da 100: oran yok
export function yuzdeYaz(e, p) {
  const o = { ...e }; if (p == null || p === 100) delete o.cutFeedPercent; else o.cutFeedPercent = p;
  if (o.cutFeed) { const c = { ...o.cutFeed }; for (const k of Object.keys(c)) if (c[k] === taban('cutFeed', Number(k), o)) delete c[k]; if (Object.keys(c).length) o.cutFeed = c; else delete o.cutFeed; }
  return o;
}
// r: bu programın reçetesi. En yüksek hız reçeteninki olur, diğerleri aynı oranda (yavaş kesilen delikler yavaş kalır)
export function receteYaz(gruplar, e, r) {
  const R = { pierceZ: r.delmeZ, pierceDelay: r.delmeSn, cutZ: r.kesimZ }; let o = yuzdeYaz(e, null);
  for (const tur of ['pierceZ', 'pierceDelay', 'cutZ', 'cutFeed']) { const l = gruplar[tur], en = Math.max(...l.map((g) => g.value)); for (const g of l) o = ayarYaz(o, tur, g.value, tur === 'cutFeed' && en > 0 ? Math.round((g.value * r.hiz) / en) : R[tur]); }
  return o;
}
export function ayarSatirlari(gruplar, e) { return SIRA.map((tur) => ({ tur, ad: AD[tur], birim: BIRIM[tur], l: gruplar[tur].map((g) => { const v = simdiki(tur, g.value, e); return { asil: g.value, sayi: g.count, v, degisti: v !== g.value }; }) })); }
// Kesim onayı ve defter için: "Kesim hızı 2500→2650"
export function degisenler(gruplar, e) { return ayarSatirlari(gruplar, e).flatMap((s) => s.l.filter((q) => q.degisti).map((q) => `${s.ad} ${formatNumber(q.asil)}→${formatNumber(q.v)}`)); }
export const bul = (metin, P) => findParams(metin, P);
export const uygula = (metin, P, e) => applyParams(metin, P, e);
// Dosyanın kafa ofseti her açılışta bu makineninkine çevrilir: başka değerle yazılmış dosya yanlış yükseklikte keserdi
export function kafayaUydur(metin, P, e, kafa) { const { headOffset, ...o } = e ?? {}; return withMachineHeadOffset(metin, P, o, kafa ?? NaN); }
// Metnin anahtarı (tabletle aynı FNV-1a)
export function anahtar(ad, metin) { let h = 0x811c9dc5; for (let i = 0; i < metin.length; i++) h = Math.imul(h ^ metin.charCodeAt(i), 0x01000193) >>> 0; return `${ad}|${metin.length}|${h.toString(16)}`; }
export { PARAM_KINDS };
