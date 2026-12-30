import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { dxfOku } from '../src/ice/dxf.js';
import { svgOku } from '../src/ice/svg.js';
import { grupla } from '../src/ice/grupla.js';
import { kutu, alan } from '../src/geo/sekil.js';
import { PARTSLIB } from './ornekler.js';

const sat = (...a) => a.join('\n');
const dxf = (var_, { birim, blok = '', tablo = '' } = {}) => sat(0, 'SECTION', 2, 'HEADER', ...(birim === undefined ? [] : [9, '$INSUNITS', 70, birim]), 0, 'ENDSEC',
  ...(tablo ? [0, 'SECTION', 2, 'TABLES', tablo, 0, 'ENDSEC'] : []), ...(blok ? [0, 'SECTION', 2, 'BLOCKS', blok, 0, 'ENDSEC'] : []), 0, 'SECTION', 2, 'ENTITIES', var_, 0, 'ENDSEC', 0, 'EOF');
const E = (t, o) => sat(0, t, ...o);
const K = (r) => kutu(r.konturlar).map((v) => Math.round(v * 10) / 10 + 0); // yayda kiriş payı 0,02
const cember = E('CIRCLE', [8, 0, 10, 10, 20, 5, 40, 5]);
const blokDeyim = (ad, ic, bx = 0, by = 0) => sat(0, 'BLOCK', 2, ad, 10, bx, 20, by, ic, 0, 'ENDBLK');

test('DXF türleri', () => {
  assert.deepEqual(K(dxfOku(dxf(cember))), [5, 0, 15, 10]);
  assert.deepEqual(K(dxfOku(dxf(E('CIRCLE', [10, 10, 20, 5, 40, 5, 230, -1])))), [-15, 0, -5, 10], 'ters yön');
  const kare = dxfOku(dxf(sat(E('LINE', [10, 0, 20, 0, 11, 50, 21, 0]), E('LINE', [10, 50, 20, 50, 11, 50, 21, 0]), E('LINE', [10, 50, 20, 50, 11, 0, 21, 50]), E('LINE', [10, 0, 20, 0, 11, 0, 21, 50]))));
  assert.equal(kare.konturlar.length, 1); assert.equal(kare.konturlar[0].closed, true);
  const kapsul = dxfOku(dxf(E('LWPOLYLINE', [90, 4, 70, 1, 10, 0, 20, 0, 10, 20, 20, 0, 42, 1, 10, 20, 20, 10, 10, 0, 20, 10, 42, 1])));
  assert.deepEqual(K(kapsul), [-5, 0, 25, 10]);
  assert.ok(Math.abs(alan(kapsul.konturlar[0].pts) - (200 + Math.PI * 25)) < 0.5);
  const eski = dxfOku(dxf(sat(E('POLYLINE', [70, 1]), E('VERTEX', [10, 0, 20, 0]), E('VERTEX', [10, 9, 20, 0]), E('VERTEX', [10, 9, 20, 9]), E('SEQEND', []))));
  assert.equal(eski.konturlar[0].pts.length, 3);
  assert.deepEqual(K(dxfOku(dxf(E('ARC', [10, 0, 20, 0, 40, 10, 50, 270, 51, 90])))), [0, -10, 10, 10]);
  const elips = dxfOku(dxf(E('ELLIPSE', [10, 0, 20, 0, 11, 20, 21, 0, 40, 0.5, 41, 0, 42, 6.283185307])));
  assert.deepEqual(K(elips), [-20, -10, 20, 10]); assert.equal(elips.konturlar[0].closed, true);
  // ikinci derece, ağırlıklı: tam çeyrek çember
  const s = dxfOku(dxf(E('SPLINE', [70, 4, 71, 2, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1, 41, 1, 41, Math.SQRT1_2, 41, 1, 10, 100, 20, 0, 10, 100, 20, 100, 10, 0, 20, 100])));
  const p = s.konturlar[0].pts;
  p.forEach((a, i) => { if (i) assert.ok(Math.abs(Math.hypot((a[0] + p[i - 1][0]) / 2, (a[1] + p[i - 1][1]) / 2) - 100) < 0.021); });
});
test('DXF blokları', () => {
  const b = blokDeyim('B', E('LINE', [10, 0, 20, 0, 11, 10, 21, 0]), 0, 0);
  const I = (o) => K(dxfOku(dxf(E('INSERT', [2, 'B', ...o]), { blok: b })));
  assert.deepEqual(I([10, 100, 20, 50]), [100, 50, 110, 50]);
  assert.deepEqual(I([10, 0, 20, 0, 50, 90]), [0, 0, 0, 10]);
  assert.deepEqual(I([10, 0, 20, 0, 41, -2]), [-20, 0, 0, 0], 'ayna + ölçek');
  assert.deepEqual(I([10, 0, 20, 0, 70, 3, 71, 2, 44, 30, 45, 40]), [0, 0, 70, 40], 'dizi');
  assert.deepEqual(K(dxfOku(dxf(E('INSERT', [2, 'D', 10, 5, 20, 5]), { blok: sat(b, blokDeyim('D', E('INSERT', [2, 'B', 10, 100, 20, 0, 50, 90]), 100, 0)) }))), [5, 5, 5, 15], 'iç içe + dayanak');
  const kendi = dxfOku(dxf(E('INSERT', [2, 'S', 10, 0, 20, 0]), { blok: blokDeyim('S', sat(cember, E('INSERT', [2, 'S', 10, 0, 20, 0]))) }));
  assert.equal(kendi.konturlar.length, 1); assert.deepEqual(kendi.atlanan, { INSERT: 1 });
});
test('DXF birimleri', () => {
  assert.equal(dxfOku(dxf(cember)).birim, 'yok');
  assert.equal(dxfOku(dxf(cember, { birim: 0 })).birim, 'yok');
  assert.equal(dxfOku(dxf(cember, { birim: 4 })).birim, 'mm');
  const i = dxfOku(dxf(cember, { birim: 1 })); assert.equal(i.birim, 'inch'); assert.deepEqual(K(i), [127, 0, 381, 254]);
  assert.deepEqual(K(dxfOku(dxf(cember, { birim: 0 }), { birim: 'inch' })), [127, 0, 381, 254]);
});
test('DXF hataları ve atlananlar', () => {
  assert.throws(() => dxfOku(dxf(E('CIRCLE', [10, '10,5', 20, 5, 40, 5]))), /virgül/);
  assert.throws(() => dxfOku('AutoCAD Binary DXF\r\n\x1a\0'), /ikili/);
  assert.throws(() => dxfOku('merhaba\ndünya'), /DXF/);
  assert.throws(() => dxfOku(''), /DXF/);
  assert.deepEqual(dxfOku(dxf(sat(cember, E('TEXT', [1, 'a']), E('TEXT', [1, 'b']), E('HATCH', [])))).atlanan, { TEXT: 2, HATCH: 1 });
  const g = dxfOku(dxf(sat(cember, E('CIRCLE', [8, 'GIZLI', 10, 90, 20, 5, 40, 5])), { tablo: sat(0, 'TABLE', 2, 'LAYER', 0, 'LAYER', 2, 'GIZLI', 70, 0, 62, -7, 0, 'ENDTAB') }));
  assert.equal(g.konturlar.length, 1); assert.deepEqual(g.atlanan, { 'gizli katman': 1 });
});
test('partslib dosyalarının hepsi açılır', { skip: !existsSync(PARTSLIB) }, () => {
  let n = 0;
  for (const f of readdirSync(PARTSLIB, { recursive: true })) if (/\.dxf$/i.test(f)) {
    const r = dxfOku(readFileSync(new URL(f.split('/').map(encodeURIComponent).join('/'), PARTSLIB), 'latin1'));
    assert.ok(r.konturlar.length && r.konturlar.every((k) => k.pts.every((p) => p.every(Number.isFinite))), f); n++;
  }
  assert.ok(n >= 20, String(n));
});

const svg = (ic, o = 'width="100mm" height="50mm" viewBox="0 0 200 100"') => svgOku(`<svg xmlns="http://www.w3.org/2000/svg" ${o}>${ic}</svg>`, { DOMParser });
test('SVG ölçü ve şekiller', () => {
  assert.deepEqual(K(svg('<rect x="20" y="0" width="100" height="40"/>')), [10, -20, 60, 0]);
  assert.equal(svg('<rect width="9" height="9"/>').birim, 'mm');
  const px = svg('<rect width="96" height="96"/>', ''); assert.deepEqual(K(px), [0, -25.4, 25.4, 0]); assert.equal(px.birim, 'yok');
  assert.deepEqual(K(svg('<circle cx="50" cy="50" r="20"/>')), [15, -35, 35, -15]);
  assert.deepEqual(K(svg('<ellipse cx="50" cy="50" rx="20" ry="10"/>')), [15, -30, 35, -20]);
  assert.ok(svg('<polygon points="0,0 10,0 10,10"/>').konturlar[0].closed);
  assert.equal(svg('<polyline points="0,0 10,0 10,10"/>').konturlar[0].closed, false);
  const y = svg('<rect width="100" height="100" rx="20"/>').konturlar[0]; assert.ok(Math.abs(alan(y.pts) - (2500 - (4 - Math.PI) * 100)) < 1);
});
test('SVG yolları', () => {
  const a = (d) => svg(`<path d="${d}"/>`, 'width="100mm" height="100mm" viewBox="0 0 100 100"').konturlar;
  assert.deepEqual(a('M0 0h10v10H0z')[0].pts.length, 4);
  assert.deepEqual(kutu(a('m10-10l5.5.5-5.5 10z')).map((v) => +v.toFixed(3)), [10, -0.5, 15.5, 10].map((v) => +v.toFixed(3)));
  const c = a('M10 0C10 5.523 5.523 10 0 10S-10 5.523-10 0-5.523-10 0-10 10-5.523 10 0Z')[0]; assert.ok(Math.abs(alan(c.pts) - Math.PI * 100) < 0.6);
  const y = a('M10 0A10 10 0 01-10 0A10 10 0 0110 0Z')[0]; assert.ok(Math.abs(alan(y.pts) - Math.PI * 100) < 0.6);
  assert.deepEqual(kutu(a('M0 0Q5 10 10 0T20 0')).map((v) => +v.toFixed(2)), [0, -5, 20, 5]);
  assert.equal(a('M0 0h9v9zM20 20h9v9z').length, 2);
  assert.throws(() => a('M0 0L5'), /bozuk/);
});
test('SVG dönüşümleri, use, atlananlar', () => {
  assert.deepEqual(K(svg('<g transform="translate(20 0)"><g transform="rotate(90) scale(2)"><rect width="10" height="5"/></g></g>')), [5, -10, 10, 0]);
  assert.deepEqual(K(svg('<g transform="rotate(90 10 10)"><rect width="20" height="10"/></g>')), [5, -10, 10, 0]);
  assert.deepEqual(K(svg('<defs><rect id="r" width="10" height="10"/></defs><use href="#r" x="20" y="0"/>')), [10, -5, 15, 0]);
  assert.deepEqual(svg('<text>a</text><rect width="5" height="5"/><rect style="display:none" width="50" height="5"/>').atlanan, { text: 1 });
  assert.throws(() => svgOku('merhaba', { DOMParser }), /SVG/);
});
test('gruplama: delik parçasıyla birlikte, ada ayrı', () => {
  const d = (x, y, r) => E('CIRCLE', [10, x, 20, y, 40, r]);
  const g = grupla(dxfOku(dxf(sat(d(100, 100, 50), d(100, 100, 30), d(100, 100, 10), d(300, 100, 50), E('LINE', [10, 0, 20, 0, 11, 9, 21, 0])))).konturlar, 7, 20);
  assert.deepEqual(g.map((s) => s.cs.length).sort(), [1, 1, 1, 2]); assert.equal(g[0].id, 7);
  assert.ok(Math.abs(kutu(g.flatMap((s) => s.cs))[0] - 20) < 1e-9);
});
