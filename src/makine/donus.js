// Sac açısı: işi iş sıfırı etrafında döndürür (hesap tabletin rotate.js'inde), çevre köşelerini bulur
import { interpret } from './tablet/gcode/interp.js';
import { rotateJob } from './tablet/gcode/rotate.js';

export const dondurNokta = ([x, y], derece, [a, b] = [0, 0]) => { const r = (derece * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), u = x - a, v = y - b; return [a + u * c - v * s, b + u * s + v * c]; };
// → { text, program, derece, kutu }: kutu, işin dönmeden önceki sınırı
export function dondurIs(text, derece = 0) {
  const P = interpret(text), t = rotateJob(text, P, derece); return { text: t, program: t === text ? P : interpret(t), derece, kutu: P.bounds };
}
// Çevre dolaşma: dönmüş dikdörtgenin köşeleri, başa dönerek
export function cevreKoseleri({ kutu, derece }) {
  if (!kutu) throw new Error('İşin sınırı bulunamadı'); const { min: a, max: b } = kutu;
  return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]].map((p) => (derece ? dondurNokta(p, derece) : p));
}
