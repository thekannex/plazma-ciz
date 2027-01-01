// Yerleştirmenin başladığı köşe ve yönü
import { test } from 'node:test'; import assert from 'node:assert/strict';
import './yazi-kur.js';
import { uret } from '../motor/uret.js'; import { yerles } from '../motor/yerles.js'; import * as Y from '../src/yerlesim.js'; import { kont } from '../src/belge.js'; import { RECETE, AYAR } from './ornekler.js';
const P = { id: 1, type: 'path', closed: true, pts: [[0, 0], [200, 0], [200, 40], [60, 40], [60, 120], [0, 120]] };
const H = [[0, 0], [1500, 0], [1500, 3000], [0, 3000]], u = async (i) => uret(i), B = Y.parcaBul([P]), G = await Y.girisleriBul(B.parcalar, RECETE, AYAR, u);
const koy = (kose, dizi, ek = {}) => yerles({ bosluk: 5, pay: 10, don: ek.don ?? 90, kose, dizi, sure: 1500, sessiz: 300, saclar: [{ id: 's', ad: 's', halka: ek.H ?? H, artik: !!ek.dolu, dolu: ek.dolu }], parcalar: B.parcalar.map((p) => ({ id: p.key, adet: ek.adet ?? 5, kerf: RECETE.kerf, halkalar: p.sekiller.flatMap(kont).map((k) => k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]])), girisler: G.girisler[p.key].map((g) => g.yol) })) });
test('5 parça 1500 × 3000 sacda seçilen köşeden başlar ve seçilen yönde dizilir', () => {
  for (const don of [0, 90, 15]) for (const kose of ['fl', 'fr', 'bl', 'br']) for (const dizi of ['y', 'x']) {
    const ad = `${kose} ${dizi} ${don}`, r = koy(kose, dizi, { don }); assert.equal(r.sigmayan.length, 0, ad); const l = Y.kopyalar(r.saclar[0], B.parcalar, G.girisler); assert.equal(l.length, 5); assert.equal(Y.denetle(l, H, { bosluk: 5, pay: 10 }).size, 0, ad);
    const b = [0, 1].map((i) => Math.min(...l.map((k) => k.b0[i]))).concat([2, 3].map((i) => Math.max(...l.map((k) => k.b0[i])))), x = kose[1] === 'r' ? 1500 - b[2] : b[0], y = kose[0] === 'b' ? 3000 - b[3] : b[1]; assert.ok(x < 25 && y < 25, `${ad}: köşeye uzaklık ${x}, ${y}`);
    const w = b[2] - b[0], h = b[3] - b[1]; assert.ok(dizi === 'y' ? h > w : w > h, `${ad}: ${w} × ${h}`); if (don === 0) assert.ok(r.saclar[0].yer.every((q) => q.deg === 0));
  }
});
test('dolu yerler ve girintili artık her yönde doğru çevrilir', () => {
  const C = [[0, 0], [700, 0], [700, 300], [400, 300], [400, 800], [0, 800]], dolu = [[[20, 20], [300, 20], [300, 200], [20, 200]]]; for (const kose of ['fl', 'fr', 'bl', 'br']) for (const dizi of ['y', 'x']) { const r = koy(kose, dizi, { H: C, dolu, adet: 4 }); assert.ok(r.saclar[0].yer.length >= 3); assert.equal(Y.denetle(Y.kopyalar(r.saclar[0], B.parcalar, G.girisler), C, { bosluk: 5, pay: 10 }, null, dolu).size, 0, kose + dizi); }
});
test('köşe seçilmediyse sıfır köşesi; eski dosya okunur, bozuk değer okunmaz', () => {
  assert.equal(Y.basKose({ bas: 'oto' }, 'fr'), 'fr'); assert.equal(Y.basKose({ bas: 'bl' }, 'fr'), 'bl'); assert.equal(Y.yerlesimOku({ ayar: { bosluk: 5 } }).ayar.bas, 'oto'); assert.equal(Y.yerlesimOku({}).ayar.dizi, 'y'); assert.throws(() => Y.yerlesimOku({ ayar: { bas: 'x' } })); assert.throws(() => Y.yerlesimOku({ ayar: { dizi: 'z' } }));
});
