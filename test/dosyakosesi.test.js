// Makinedeki dosyanın sıfır köşesi: programın kendi dosyaları dört köşede de doğru tanınır
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dosyaKosesi } from '../src/ui/makine.js';
import { interpret } from '../src/makine/tablet/gcode/interp.js';
import { uret } from '../motor/uret.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';
test('sıfır köşesi dosyadan okunur', () => {
  for (const kose of ['fl', 'fr', 'bl', 'br']) { const g = uret({ ...ORNEKLER.plaka, recete: RECETE, ayar: { ...AYAR, kose } }).gcode, B = interpret(g).bounds; assert.equal(dosyaKosesi(g, B), kose); assert.equal(dosyaKosesi(g.replace(/PLAZMA-SIFIR-KOSE/, ''), B), kose, 'etiketsiz ' + kose); }
  assert.equal(dosyaKosesi('; PLAZMA-SIFIR-KOSE: rl', null), 'bl'); assert.equal(dosyaKosesi('', { min: [-20, -20], max: [20, 20] }), null); assert.equal(dosyaKosesi('', null), null);
});
