import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { uret, yerlestir, MotorHatasi, _bozTest } from '../motor/uret.js';
import { uretIscide } from '../motor/isci.js';
import { DOSYALAR, HEDEF, KAYNAK, TABLET, ozet } from '../motor/kopyala.js';
import { cember } from '../src/geo/sekil.js';
import { interpret } from '../src/tablet/interp.js';
import { ORNEKLER, flans, RECETE, AYAR, dik } from './ornekler.js';

const say = (g, re) => (g.match(re) || []).length;
const xy = (g) => g.split('\n').filter((l) => /^\s*G[0-3] .*X/.test(l)).map((l) => [Number(/X(-?[\d.]+)/.exec(l)[1]), Number(/Y(-?[\d.]+)/.exec(l)[1])]);
const govde = (g) => g.split('\n').filter((l) => !/GCODE Generated/.test(l)).join('\n');
const istek = (o = {}) => ({ ...flans(), recete: RECETE, ayar: AYAR, ...o });

test('özetler değişmemiş', () => {
  const o = JSON.parse(readFileSync(new URL('../motor/OZET.json', import.meta.url)));
  for (const d of DOSYALAR) {
    assert.equal(ozet(join(HEDEF, d)), o[d], d);
    if (existsSync(join(KAYNAK, d))) assert.equal(ozet(join(KAYNAK, d)), o[d], 'kaynak değişmiş: ' + d);
  }
  assert.equal(ozet(TABLET.hedef), o['tablet/interp.js']);
  if (existsSync(TABLET.kaynak)) assert.equal(ozet(TABLET.kaynak), o['tablet/interp.js'], 'tablet yorumlayıcısı değişmiş');
});

test('flanş: 4 delme, delikler önce', () => {
  const { gcode, uyarilar } = uret(istek());
  assert.equal(say(gcode, /; Tool On/g), 4);
  assert.equal(say(gcode, /\bM5\b/g), 0);
  assert.deepEqual(uyarilar, []);
  const bloklar = gcode.split(/; Tool On/).slice(1);
  bloklar.forEach((b) => assert.match(b, /^M3 S0; Tool Off$/m));
  const en = bloklar.map((b) => { const p = xy(b.split('Tool Off')[0]); return Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1])); });
  assert.ok(en[3] > 190 && en.slice(0, 3).every((v) => v < 90), String(en));
  assert.match(gcode.trimEnd(), /M3 S0$/);
});

test('Ø1.2 delik reddedilir', () => {
  assert.throws(() => uret({ delikler: [cember(50, 50, 1.2), cember(80, 50, 10)], dislar: [dik(0, 0, 120, 100)], recete: RECETE, ayar: AYAR }),
    (e) => e instanceof MotorHatasi && JSON.stringify(e.konturlar) === '[{"tur":"delik","sira":0}]');
});

test('eski işleyici hata verirse üretim durur', () => {
  for (const ad of ['plazmaArcFit', 'plazmaPostProcess', 'plazmaQualityPrep']) {
    _bozTest(ad);
    try { assert.throws(() => uret(istek()), MotorHatasi, ad); } finally { _bozTest(null); }
  }
  assert.ok(uret(istek()).gcode);
});

test('delme → yerinde kesim yüksekliğine iniş → giriş: torç ilerlerken hiç alçalmaz', () => {
  for (const [ad, o] of Object.entries(ORNEKLER)) for (const girisTur of ['arc', 'straight']) for (const leadin of [0, 3, 6]) {
    const { gcode } = uret({ ...o, recete: { ...RECETE, leadin, girisTur }, ayar: AYAR }), P = interpret(gcode), n = ad + ' ' + girisTur + ' ' + leadin;
    assert.equal(P.contours.length, o.delikler.length + o.dislar.length, n);
    for (const c of P.contours) {
      const h = P.lines.slice(c.torchOnLine, c.torchOffLine).filter((l) => l.motion), [inis, ...kesim] = h;
      assert.deepEqual([inis.from, inis.to[2]], [[inis.to[0], inis.to[1], RECETE.delmeZ], RECETE.kesimZ], n); assert.ok(c.delayLine < inis.index, n);
      assert.ok(kesim.length && kesim.every((l) => l.from[2] === RECETE.kesimZ && l.to[2] === RECETE.kesimZ), n);
    }
  }
});

test('fr köşesi', () => {
  const { gcode } = uret(istek({ ayar: { ...AYAR, kose: 'fr' } }));
  assert.match(gcode, /^; PLAZMA-SIFIR-KOSE: fr \(sag on\)\n/);
  for (const [x, y] of xy(gcode)) assert.ok(x <= 0 && y >= 0, x + ',' + y);
});

test('uzaktaki ve eksi çizim aynı G-code', () => {
  const a = govde(uret(istek()).gcode);
  const b = uret(istek(flans(5000, -900)));
  assert.equal(govde(b.gcode), a);
  const y = yerlestir([...flans().delikler, ...flans().dislar], RECETE, AYAR);
  assert.ok(Math.abs(b.kayma[0] + 5000 - y.kayma[0]) < 1e-6 && Math.abs(b.kayma[1] - 900 - y.kayma[1]) < 1e-6);
});

test('dört köşede de lead-in sınır içinde', () => {
  for (const kose of ['fl', 'fr', 'bl', 'br']) for (const leadin of [3, 10]) {
    const { gcode } = uret(istek({ recete: { ...RECETE, leadin }, ayar: { ...AYAR, kose } }));
    for (const [x, y] of xy(gcode)) {
      assert.ok(kose[1] === 'r' ? x <= 0 : x >= 0, kose + ' X' + x);
      assert.ok(kose[0] === 'b' ? y <= 0 : y >= 0, kose + ' Y' + y);
    }
    assert.ok(say(gcode, /lead-in|giris/g) >= 4);
  }
});

test('küçük delik %60 hız', () => {
  const { gcode } = uret({ delikler: [cember(50, 50, 8)], dislar: [dik(0, 0, 120, 100)], recete: RECETE, ayar: AYAR });
  assert.match(gcode.split('; Tool On')[1].split('Tool Off')[0], /F1500/);
  assert.match(gcode.split('; Tool On')[2], /F2500/);
});

test('ağır iş ana iş parçacığını durdurmaz', async () => {
  const delikler = []; for (let i = 0; i < 199; i++) delikler.push(cember(20 + (i % 20) * 30, 20 + Math.floor(i / 20) * 30, 12));
  let son = performance.now(), enUzun = 0;
  const t = setInterval(() => { const s = performance.now(); enUzun = Math.max(enUzun, s - son); son = s; }, 5);
  const r = await uretIscide({ delikler, dislar: [dik(0, 0, 620, 320)], recete: RECETE, ayar: AYAR });
  clearInterval(t);
  assert.equal(say(r.gcode, /; Tool On/g), 200);
  assert.ok(enUzun < 100, 'durma ' + enUzun);
  await assert.rejects(uretIscide({ delikler: [cember(9, 9, 1)], dislar: [], recete: RECETE, ayar: AYAR }), (e) => e instanceof MotorHatasi && e.konturlar.length === 1);
});

test('iç içe parça: en içteki önce kesilir', () => {
  const c = (d, derinlik) => ({ ...cember(100, 100, d), derinlik });
  const { gcode } = uret({ delikler: [c(120, 1), c(20, 3)], dislar: [{ ...dik(0, 0, 200, 200), derinlik: 0 }, c(60, 2)], recete: RECETE, ayar: AYAR });
  const en = gcode.split('; Tool On').slice(1).map((b) => { const g = b.split('Tool Off')[0], p = xy(g).map((q) => q[0]);
    const yay = [...g.matchAll(/I(-?[\d.]+) J(-?[\d.]+)/g)].map((m) => 2 * Math.hypot(m[1], m[2]));
    return Math.round(Math.max(Math.max(...p) - Math.min(...p), ...yay)); });
  assert.equal(en.length, 4);
  assert.ok(en.every((v, i) => !i || v > en[i - 1]), String(en));
  assert.throws(() => uret({ delikler: [c(120, 1), c(1, 3)], dislar: [], recete: RECETE, ayar: AYAR }), (e) => JSON.stringify(e.konturlar) === '[{"tur":"delik","sira":1}]');
});
