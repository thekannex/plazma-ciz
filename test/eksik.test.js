// 0.5 hazırlığı: tabletteki makine listesi, dosya ayarları, defter ve kara kutunun karşılığı
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startFakeNetwork } from '../../plazma-tablet/tools/fake-network.mjs';
import * as TP from '../../plazma-tablet/www/js/ui/tab-params.js';
import { recipeEdits } from '../../plazma-tablet/www/js/ui/recipes.js';
import { matchFound } from '../../plazma-tablet/www/js/store.js';
import { Makineler, eslestir } from '../src/makine/makineler.js';
import * as DA from '../src/makine/dosyaayar.js';
import { GDepo, EN_COK } from '../src/makine/gdepo.js';
import { Makine } from '../src/makine/makine.js';
import { interpret } from '../src/tablet/interp.js';
import { uret } from '../motor/uret.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';

const ag = createRequire(import.meta.url)('../ag.cjs'), bekle = (ms) => new Promise((r) => setTimeout(r, ms)), kapat = [];
after(() => { kapat.forEach((f) => f()); setTimeout(() => process.exit(), 200).unref(); });
const olana = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return; await bekle(10); } throw new Error('olmadı: ' + f); };
class Depo { m = new Map(); getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const G = uret({ ...ORNEKLER.plaka, recete: RECETE, ayar: { ...AYAR, kose: 'fl' } }).gcode, P = interpret(G), GR = DA.bul(G, P).groups;

test('dosya ayarı kuralları tabletle birebir aynı', () => {
  let a = {}, b = {}, tohum = 7; const r = () => (tohum = (tohum * 48271) % 2147483647) / 2147483647, R = { id: 'x', ad: 'x', delmeZ: 3, delmeSn: 1.5, kesimZ: 1.6, hiz: 2650 }, TR = { pierceZ: 3, pierceDelay: 1.5, cutZ: 1.6, cutFeed: 2650 };
  for (let i = 0; i < 400; i++) {
    const q = r();
    if (q < 0.2) { const p = [null, 80, 100, 115][Math.floor(r() * 4)]; a = DA.yuzdeYaz(a, p); b = TP.setFeedPercent(b, p); } else if (q < 0.3) { a = DA.receteYaz(GR, a, R); b = recipeEdits(GR, b, TR); } else { const k = DA.PARAM_KINDS[Math.floor(r() * 7)], g = GR[k][Math.floor(r() * GR[k].length)]; if (!g) continue; const v = r() < 0.3 ? g.value : Math.round(r() * 3000); a = DA.ayarYaz(a, k, g.value, v); b = TP.setParamEdit(b, k, g.value, v); }
    assert.deepEqual(a, b); for (const k of DA.PARAM_KINDS) for (const g of GR[k]) assert.equal(DA.simdiki(k, g.value, a), TP.effectiveValue(k, g.value, b));
  }
  assert.equal(DA.anahtar('a.nc', G), TP.editsKey('a.nc', G));
});
test('ayar değişince yalnız o sayılar değişir; geri alınca dosya aynen döner', () => {
  const hiz = GR.cutFeed.at(-1).value, e = DA.ayarYaz({}, 'cutFeed', hiz, 2222), s = DA.uygula(G, P, e); assert.equal(s.changes.length, GR.cutFeed.at(-1).count); assert.ok(s.text.includes('F2222')); assert.deepEqual(interpret(s.text).lines.map((l) => l.to), P.lines.map((l) => l.to));
  assert.deepEqual(DA.degisenler(GR, e), [`Kesim hızı ${hiz}→2222`]); assert.equal(DA.uygula(G, P, DA.ayarYaz(e, 'cutFeed', hiz, hiz)).text, G);
});
test('başka kafa ofsetiyle yazılmış dosya bu makineninkine çevrilir', () => {
  const D = G.replace(/(G10 L20 P1 Z)-?[\d.]+/g, '$1-3'), Q = interpret(D), e = DA.kafayaUydur(D, Q, {}, -2), t = DA.uygula(D, Q, e).text; assert.doesNotMatch(t, /G10 L20 P1 Z-3/); assert.match(t, /G10 L20 P1 Z-2/); assert.deepEqual(DA.kafayaUydur(D, Q, { headOffset: { '-3': -1 } }, -2), e); assert.deepEqual(DA.kafayaUydur(D, Q, {}, null), {});
});
test('yanlış değer kabul edilmez', () => { assert.equal(DA.degerHatasi('cutZ', 1.5), null); for (const [k, v] of [['cutZ', 0], ['cutFeed', -1], ['pierceDelay', -0.1], ['headOffset', 1], ['cutZ', NaN]]) assert.ok(DA.degerHatasi(k, v), k + v); assert.equal(DA.degerHatasi('headOffset', -2), null); assert.equal(DA.degerHatasi('pierceDelay', 0), null); });

test('makine eşleme tabletle aynı: adres değişince adından, belirsizse tahmin yok', () => {
  let t = 11; const r = (n) => (t = (t * 48271) % 2147483647) % n, ad = () => ['a', 'b', null][r(3)];
  for (let i = 0; i < 500; i++) { const k = Array.from({ length: r(4) }, (_, j) => ({ id: 'm' + j, ip: '10.0.0.' + r(4), hostname: ad() })), f = [...new Set(Array.from({ length: r(4) }, () => r(4)))].map((x) => ({ ip: '10.0.0.' + x, hostname: ad() })), s = eslestir(k, f), T = matchFound(k.map((m) => ({ ...m, lastIp: m.ip })), f); assert.deepEqual([s.es, s.belirsiz], [T.matches, T.ambiguous]); }
});
test('makine listesi: eski tek kayıt taşınır, ad verilir, adres güncellenir, silinir', () => {
  const d = new Depo(); d.setItem('kart', JSON.stringify({ ip: '192.168.1.5', port: 80, wsPort: 81, ad: 'fluidnc' })); let l = new Makineler(d); assert.equal(l.liste.length, 1); const m = l.liste[0]; assert.equal(m.hostname, 'fluidnc'); l.kaydet({ ...m, ad: 'Büyük plazma', ip: '192.168.1.9' }); l = new Makineler(d); assert.equal(l.liste.length, 1); assert.equal(l.liste[0].ad, 'Büyük plazma'); assert.equal(l.liste[0].ip, '192.168.1.9');
  l.kaydet({ ad: 'fluidnc', hostname: 'fluidnc', ip: '192.168.1.9', port: 80, wsPort: 81 }); assert.equal(l.liste.length, 1); assert.equal(l.liste[0].ad, 'Büyük plazma'); l.kaydet({ ad: 'ikinci', hostname: 'ikinci', ip: '192.168.1.20' }); assert.equal(l.liste.length, 2); l.sil(m.id); assert.deepEqual(l.liste.map((q) => q.ad), ['ikinci']); assert.equal(new Makineler(d).liste.length, 1); d.setItem('makineler', '{bozuk'); assert.deepEqual(new Makineler(d).liste, []);
});
test('son dosyalar: en yeni başta, aynı dosya bir kez, sınırı aşmaz, yazma sırası karışmaz', async () => {
  const y = []; const g = new GDepo([], async (m) => { await bekle(y.length ? 0 : 20); y.push(JSON.parse(m).length); }); const k = g.ekle({ ad: 'a.nc', metin: 'G0', kaynak: 'kart' }); g.ayar(k.key, { cutZ: { 1: 2 } }); g.ekle({ ad: 'b.nc', metin: 'G1', kaynak: 'bilgisayar' }); assert.deepEqual(g.ekle({ ad: 'a.nc', metin: 'G0', kaynak: 'cizim' }).edits, { cutZ: { 1: 2 } }); assert.deepEqual(g.liste.map((q) => q.ad), ['a.nc', 'b.nc']);
  for (let i = 0; i < 30; i++) g.ekle({ ad: i + '.nc', metin: 'x' + i, kaynak: 'kart' }); assert.equal(g.liste.length, EN_COK); assert.equal(g.liste[0].ad, '29.nc'); await olana(() => y.length === 34); assert.equal(y.at(-1), EN_COK); assert.throws(() => GDepo.oku({}), /bozuk/);
});

async function bagla(satir = 8, d = new Depo()) {
  const n = await startFakeNetwork(), b = n.board; kapat.push(() => n.close()); b.lineMs = satir; for (const [ax, max, pos] of [['x', 1750, 'true'], ['y', 3150, 'false'], ['z', 100, 'true']]) Object.assign(b.settings, { [`$/axes/${ax}/max_travel_mm`]: String(max), [`$/axes/${ax}/homing/mpos_mm`]: '0.000', [`$/axes/${ax}/homing/positive_direction`]: pos }); b.wco = [-900, 650, -40]; b.mpos = [-850, 700, -30];
  const w = b._command.bind(b); b._command = (l) => { if (l === '$SS') { b.lines.push(l); b.inject('[MSG:INFO: FluidNC v4.0.3]'); b.inject('[MSG:ERR: panic reset]'); b.inject('ok'); return; } w(l); };
  const m = new Makine({ ag, depo: d }); kapat.push(() => m.session?.close()); m.baglan(await m.bul('127.0.0.1:' + n.port)); await olana(() => m.bagli && m.eksen && m.sifir && m.izin('jog') && m.session.settled()); return { n, b, m, d };
}
test('arama: ilerleme bildirir, bulur, bırakılınca durur', async () => {
  const n = await startFakeNetwork(); kapat.push(() => n.close()); const m = new Makine({ ag, depo: new Depo() }), il = [], f = await m.tara(null, { hosts: ['127.0.0.1', '127.0.0.2'], port: n.port, ilerleme: (a, t) => il.push([a, t]) }); assert.equal(f.length, 1); assert.deepEqual(il.at(-1), [2, 2]);
  let sor = 0; const k = new Makine({ ag: { get: async () => { sor++; return null; }, adresler: async () => [] }, depo: new Depo() }); await k.tara(null, { agi: '192.168.7' }); assert.equal(sor, 254); sor = 0; let dur = false; await k.tara(null, { agi: '192.168.7', ilerleme: () => { dur = true; }, birak: () => dur }); assert.ok(sor < 80, String(sor)); await assert.rejects(k.tara(null), /ağa bağlı değil/); await assert.rejects(k.tara(null, { agi: 'abc' }), /Geçersiz/);
});
test('defter ve kara kutu kesimi, kopmayı, alarmı ve açılış kaydını kendiliğinden yazar', async () => {
  const { b, m } = await bagla(), D = m.kayit.defter, K = () => m.kayit.kutu.list(); b.inject('[MSG:Machine: Plazma]'); await olana(() => b.lines.includes('$SS')); await olana(() => K().some((e) => e.kind === 'boot' && e.panic)); assert.equal(b.lines.filter((l) => l === '$SS').length, 1); assert.ok(K().some((e) => e.kind === 'back'));
  await m.basla({ text: G, ad: 'plaka', meta: { amper: 58, key: 'k1', ozet: '4 mm', edits: { cutZ: { 1: 2 } }, degisen: ['x'] } }); await olana(() => m.runner.state === 'running'); assert.equal(D.list().length, 1); assert.equal(D.list()[0].result, null); await olana(() => m.runner.state === 'done', 20000); const e = D.list()[0]; assert.deepEqual([e.fileName, e.result, e.amps, e.key, e.ozet, e.edits], ['plaka', 'done', '58', 'k1', '4 mm', { cutZ: { 1: 2 } }]); assert.ok(e.endedAt >= e.startedAt);
  await olana(() => m.izin('jog') && m.session.settled()); await m.basla({ text: G, ad: 'kuru', kuru: true }); await olana(() => m.runner.state === 'done', 20000); assert.equal(D.list().length, 1); assert.ok(K().some((q) => q.kind === 'job' && q.job === 'done')); b.alarm(1); await olana(() => K().some((q) => q.kind === 'alarm' && q.code === 1));
});
test('yarım kesim ve devamı defterde birbirine bağlanır; depo yazamasa da kesim sürer', async () => {
  const { b, m } = await bagla(60), D = m.kayit.defter; await m.basla({ text: G, ad: 'plaka' }); await bekle(900); await m.duraklat(); await olana(() => m.yarim && m.izin('jog') && m.session.settled()); assert.equal(D.list()[0].result, 'pause'); b.lineMs = 6; m.sifirOnayla?.(); await m.devam('contour'); await olana(() => m.runner.state === 'done', 20000); assert.equal(D.list().length, 2); assert.equal(D.list()[0].result, 'done'); assert.equal(D.list()[1].resumed, true); assert.equal(D.list()[0].resumeOf, D.list()[1].logId);
  const d = new Depo(), yaz = d.setItem.bind(d); d.setItem = (k, v) => { if (k === 'journal' || k === 'karakutu') throw new Error('dolu'); yaz(k, v); }; const q = await bagla(4, d), ce = console.error; console.error = () => {}; try { await q.m.basla({ text: G, ad: 'a' }); await olana(() => q.m.runner.state === 'done', 20000); } finally { console.error = ce; }
});
