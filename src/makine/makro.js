// Makrolar: hazır liste (tabletinkiyle aynı, testle denetlenir), saklama ve kurallar
import { parseMacroLines, needsConfirm, validateMacro } from './tablet/macros/macros.js';

export const HAZIR_MAKROLAR = [
  ['XY sıfıra git', 'G90 G0 X0 Y0'],
  ['Z sıfıra git', 'G90 G0 Z0'],
  ['Z 10 mm yukarı', 'G91 G0 Z10\nG90'],
  ['Z prob (sıfırla)', 'G38.2 Z-20 F50\nG10 L20 P1 Z0\nG91 G0 Z5\nG90'],
  ['Torç / iş mili kapat', 'M3 S0'],
  ['Torç testi', 'M3 S1000\nG4 P0.5\nM3 S0'],
  ['Torcu en üste çek', '$HZ'],
  ['Kaldır, XY sıfıra git', '$HZ\nG90 G0 X0 Y0'],
  ['Prob testi (sıfırlamaz)', 'G91\nG38.2 Z-30 F60\nG0 Z10\nG90'],
  ['Kipleri sıfırla', 'M3 S0\nG90 G21 G17 G94 G54'],
];
const yeniId = () => globalThis.crypto.randomUUID(), hazirlar = () => HAZIR_MAKROLAR.map(([name, gcode]) => ({ id: yeniId(), name, gcode }));
// M3 kipi 'M3 S0'dan sonra da sürer: tek başına S1000 da torcu yakar
const satirAcar = (l) => { const u = l.toUpperCase().replace(/\s+/g, ''); return needsConfirm(l) || (!u.startsWith('$') && (u.match(/S[\d.]+/g) ?? []).some((q) => Number(q.slice(1)) !== 0)); };
export const torcAcar = (gcode) => satirlar(gcode).some(satirAcar);
// Makro yarım kalırsa ya da kipi geri almadan biterse karta yazılır
export const KIP = 'G90 G21 G94 G54';
export function kipBozuk(gcode) {
  const k = {}; for (const l of satirlar(gcode)) { const u = l.toUpperCase().replace(/\s+/g, ''); if (u.startsWith('$')) continue; for (const [, n] of u.matchAll(/G0*(\d+(?:\.\d+)?)/g)) { const g = +n; if (g === 90 || g === 91) k.a = g === 91; else if (g === 20 || g === 21) k.b = g === 20; else if (g === 93 || g === 94) k.c = g === 93; else if (g >= 54 && g < 60) k.d = g !== 54; } }
  return Object.values(k).some(Boolean);
}
// Dosyada torç yanarken M5 geliyor mu: bu makinede M5 bir kez torcu söndürmedi
export function m5leKapatir(gcode) {
  let acik = false; for (const l of satirlar(gcode)) { const u = l.toUpperCase().replace(/\s+/g, ''); if (acik && /(^|[^A-Z])M0*5(?!\d)/.test(u)) return true; if (satirAcar(l)) acik = true; else if (/(^|[^A-Z])M0*[34](?!\d)/.test(u)) acik = false; }
  return false;
}
export const satirlar = (gcode) => parseMacroLines(gcode);
// null ya da kullanıcıya gösterilecek hata
export function makroDenetle(m) {
  const h = validateMacro(m); if (h) return h; const l = satirlar(m.gcode);
  if (l.some((s) => /^\$(SD|LocalFS)\/Run/i.test(s.replace(/\s+/g, '')))) return 'Makro dosya çalıştıramaz: dosyayı "Makinedeki dosyalar"dan aç';
  let acik = false; for (const s of l) { if (torcAcar(s)) acik = true; else if (/(^|[^A-Z])M0*[34](?!\d)/.test(s.toUpperCase().replace(/\s+/g, ''))) acik = false; }
  return acik ? 'Torcu açan makro torcu kapatarak bitmeli: son satıra M3 S0 yaz' : null;
}
export class Makrolar {
  constructor(depo) { this.depo = depo; }
  get liste() {
    let l = null; try { l = JSON.parse(this.depo.getItem('makrolar')); } catch { /* bozuk */ }
    if (Array.isArray(l)) return l.filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.gcode === 'string');
    return this.#yaz(hazirlar());
  }
  #yaz(l) { this.depo.setItem('makrolar', JSON.stringify(l)); return l; }
  kaydet({ id = yeniId(), name, gcode }) { const m = { id, name: String(name).trim(), gcode: String(gcode).trim() }, h = makroDenetle(m); if (h) throw new Error(h); const l = this.liste; this.#yaz(l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? m : x)) : [...l, m]); }
  sil(id) { this.#yaz(this.liste.filter((m) => m.id !== id)); }
  // Listede olmayan hazır makrolar
  get eksik() { const v = new Set(this.liste.map((m) => m.gcode.trim())); return hazirlar().filter((m) => !v.has(m.gcode)); }
  hazirlariGetir() { this.#yaz([...this.liste, ...this.eksik]); }
}
