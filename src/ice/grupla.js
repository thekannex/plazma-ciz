// Açılan konturlar → şekiller: her parça kendi delikleriyle tek şekil olur
import { coz } from '../geo/analiz.js';
import { kutu } from '../geo/sekil.js';

export function grupla(konturlar, ilkId, sagaKoy = 0) {
  if (!konturlar.length) return [];
  const b = kutu(konturlar), f = (p) => [p[0] - b[0] + sagaKoy, p[1] - b[1]];
  const ks = konturlar.map((k) => ({ pts: k.pts.map(f), closed: k.closed }));
  const r = coz(ks.map((k, i) => ({ id: i, type: 'path', ...k }))), aile = new Map(r.dislar.map((o) => [o, [ks[o.sekilId]]]));
  for (const d of r.delikler) aile.get(d.ust).push(ks[d.sekilId]);
  return [...aile.values(), ...r.acik.map((o) => [ks[o.sekilId]])].map((cs, i) => ({ type: 'import', id: ilkId + i, cs }));
}
