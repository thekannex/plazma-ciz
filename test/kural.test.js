import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uret } from '../motor/uret.js';
import { kuralDenetle } from '../src/geo/kural.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';
import { coz } from '../src/geo/analiz.js';

const R10 = { ...RECETE, kalinlik: 10, kerf: 1.8, hiz: 1200, leadin: 6, delmeSn: 1.5 };
const P = ORNEKLER.kucukDelik, G = uret({ ...P, recete: RECETE, ayar: AYAR }).gcode;
const den = (g, o = {}) => kuralDenetle(g, { recete: RECETE, ayar: AYAR, konturSayisi: 3, ...o });

test('bütün örnekler, dört köşe, iki reçete temiz', () => {
  for (const [ad, o] of Object.entries(ORNEKLER)) for (const recete of [RECETE, R10, { ...RECETE, leadin: 0 }]) for (const kose of ['fl', 'fr', 'bl', 'br']) {
    const c = coz([...o.delikler, ...o.dislar].map((k, i) => ({ id: i, type: 'path', ...k }))), ayar = { ...AYAR, kose };
    const al = (l) => l.map((q) => ({ ...q.kontur, derinlik: q.derinlik }));
    const g = uret({ delikler: al(c.delikler), dislar: al(c.dislar), recete, ayar }).gcode;
    assert.deepEqual(kuralDenetle(g, { recete, ayar, konturSayisi: o.delikler.length + o.dislar.length }), [], ad + ' ' + kose + ' leadin ' + recete.leadin);
  }
});

const BOZ = {
  'M5': [(g) => g.replace('M3 S0; Tool Off', 'M5'), /M3/],
  'torç açık bitiş': [(g) => g.slice(0, g.lastIndexOf('M3 S0; Tool Off')), /torç açıkken bitiyor|eksik/],
  'torç kapatılmadan G0': [(g) => g.replace(/M3 S0 ;[^\n]*\n([^\n]*\n)M3 S0; Tool Off\n/, '$1'), /boşta hareket|kesim/i],
  'torç kapalıyken S': [(g) => g.replace(/(torc kapali, hareket devam\nG3 [^\n]*)/, '$1 S1000'), /torcu yakar/],
  'prob yok': [(g) => g.replace(/G38[^\n]*\n/, ''), /eksik/],
  'sıfırlama yok': [(g) => g.replace(/G10[^\n]*\n/, ''), /eksik|sıra/],
  'bekleme yok': [(g) => g.replace(/G4[^\n]*\n/, ''), /eksik/],
  'bekleme farklı': [(g) => g.replace('G4 P1;', 'G4 P0.1;'), /bekleme/],
  'delme yüksekliği': [(g) => g.replace('G0 Z3.8', 'G0 Z0.8'), /delme yüksekliği/],
  'kesim yüksekliği': [(g) => g.replace(/Z1\.5000/g, 'Z0.5000'), /kesim yüksekliği/],
  'girişte alçalma': [(g) => g.replace(/^G1 F300 Z1\.5000; Direct Plunge\n/m, ''), /alçalıyor/],
  'hız': [(g) => g.replace(/F2500/g, 'F5000'), /hız/],
  'küçük delik hızı': [(g) => g.replace(/F1500/g, 'F2500'), /küçük delik|hız/],
  'eksik kontur': [(g) => g.replace(/G0 Z10[^\n]*\nG0 X[\s\S]*?Tool Off\n/, ''), /bekleniyordu/],
  'göreli kesim': [(g) => g.replace('G90; Absolute\n', ''), /göreli/],
  'sac dışı': [(g) => g.replace('G0 X', 'G0 X-'), /dışarı/],
  'dış önce': [(g) => { const i = g.indexOf('; Operation 1'), j = g.lastIndexOf('M3 S0'), b = g.indexOf('; Operation 0'); return g.slice(0, b) + g.slice(i, j) + g.slice(b, i) + g.slice(j); }, /içinde/],
  'çözülemeyen': [(g) => g.replace('G90', 'G92 X0'), /çözülemedi/],
};
test('her bozukluk yakalanır', () => {
  assert.deepEqual(den(G), []);
  for (const [ad, [f, re]] of Object.entries(BOZ)) {
    const g = f(G); assert.notEqual(g, G, ad + ': bozulmadı');
    assert.ok(den(g).some((m) => re.test(m)), ad + ': ' + JSON.stringify(den(g)));
  }
  assert.ok(den(G, { ayar: { ...AYAR, kose: 'fr' } }).length);
});
