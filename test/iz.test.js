import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ilerle, Iz } from '../src/makine/iz.js';
import { interpret } from '../src/tablet/interp.js';
import { uret } from '../motor/uret.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';

const K = [[0, 0], [100, 0], [100, 50], [0, 50], [0, 0], [3, 0]];
test('torcun yol üstündeki yeri', () => { const a = ilerle(K, [40, 0.1], 0); assert.equal(a.i, 0); assert.ok(Math.abs(a.p[0] - 40) < 1e-9); const b = ilerle(K, [100, 20], a.i); assert.equal(b.i, 1); assert.equal(ilerle(K, [50, 25], 1), null); });
test('kapanışta geri sıçramaz', () => { assert.equal(ilerle(K, [0, 10], 3).i, 3); assert.equal(ilerle(K, [1, 0], 3).i, 4); assert.equal(ilerle(K, [1, 0], 0).i, 0); });
test('kesilen konturlar sırayla biter, torç yukarıdayken ilerlemez', () => {
  const u = uret({ ...ORNEKLER.plaka, recete: RECETE, ayar: { ...AYAR, kose: 'fl' } }), z = new Iz(interpret(u.gcode), u.gcode, u.kayma), D = (p) => [p[0] + u.kayma[0], p[1] + u.kayma[1]]; assert.equal(z.yollar.length, 5); assert.equal(z.kontur, -1);
  z.ornek([...D(z.yollar[0][0]), 10], 5, 5); assert.equal(z.kontur, -1);
  for (const y of z.yollar.slice(0, 2)) for (const p of y) z.ornek([...D(p), 1.5], 5, 5);
  assert.equal(z.kontur, 1); assert.deepEqual(z.kesilen(z.yollar.length).tam, [0]); assert.ok(z.kesilen().yarim.length > 5);
});
test('süren işe sonradan bağlanınca yüzdeden başlar', () => { const u = uret({ ...ORNEKLER.plaka, recete: RECETE, ayar: { ...AYAR, kose: 'fl' } }), z = new Iz(interpret(u.gcode), u.gcode, u.kayma); z.ornek([0, 0, 10], 70, 5); assert.ok(z.kontur >= 1 && z.kontur < 4); });
