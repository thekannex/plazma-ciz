// Yalnız sahte kartla: gerçek makineye hiçbir test bağlanmaz.
import { test as tek, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startFakeNetwork } from '../../plazma-tablet/tools/fake-network.mjs';
import { KAYNAK, HEDEF, DOSYALAR, ozet } from '../src/makine/kopyala.js';
import { Makine } from '../src/makine/makine.js';
import { interpret } from '../src/tablet/interp.js';
import { cardText } from '../src/makine/tablet/gcode/card-text.js';
import { uret } from '../motor/uret.js';
import { tabletMakrolari } from './tablet-makro.js';
import { HAZIR_MAKROLAR, Makrolar, makroDenetle, torcAcar, kipBozuk, m5leKapatir } from '../src/makine/makro.js';
import { dondurNokta } from '../src/makine/donus.js';
import { ORNEKLER, RECETE, AYAR } from './ornekler.js';

const ag = createRequire(import.meta.url)('../ag.cjs'), bekle = (ms) => new Promise((r) => setTimeout(r, ms)), kapat = [];
after(() => { kapat.forEach((f) => { try { f(); } catch {} }); setTimeout(() => process.exit(), 200).unref(); });
const olana = async (f, ms = 8000, ad = f) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return; await bekle(10); } throw new Error('olmadı: ' + ad); };
class Depo { m = new Map(); getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const G = uret({ ...ORNEKLER.plaka, recete: RECETE, ayar: { ...AYAR, kose: 'fl' } }).gcode, P = interpret(G), YG = cardText(G);
async function kart({ satir = 4 } = {}) {
  const n = await startFakeNetwork(), b = n.board; kapat.push(() => n.close()); b.lineMs = satir;
  for (const [ax, max, pos] of [['x', 1750, 'true'], ['y', 3150, 'false'], ['z', 100, 'true']]) Object.assign(b.settings, { [`$/axes/${ax}/max_travel_mm`]: String(max), [`$/axes/${ax}/homing/mpos_mm`]: '0.000', [`$/axes/${ax}/homing/positive_direction`]: pos });
  b.wco = [-900, 650, -40]; b.mpos = [-850, 700, -30]; n.bayt = []; n.sagir = false; const e = b._emit.bind(b); b._emit = (x) => { if (!n.sagir) e(x); }; const w = b.write.bind(b); b.write = (d) => { if (n.sagir) return; n.bayt.push(...[...d].filter((v) => v !== 0x3f)); w(d); };
  return n;
}
function makine(depo = new Depo(), runnerAyar = {}) { const m = new Makine({ ag, depo, runnerAyar }); kapat.push(() => { m.session?.close(); }); return m; }
async function bagla(n, m = makine()) { m.baglan(await m.bul('127.0.0.1:' + n.port)); await olana(() => m.bagli && m.eksen && m.sifir && m.izin('jog') && m.session.settled(), 8000, 'bağlantı'); return m; }

// Her testin kendi kartı var: birlikte koşarlar
const liste = [], test = (ad, f) => liste.push([ad, f]);
test('tablet modülleri değiştirilmeden kopyalanmış', () => { const o = JSON.parse(readFileSync(join(HEDEF, '../OZET.json'))); for (const d of DOSYALAR) { assert.equal(ozet(join(HEDEF, d)), o[d], d); assert.equal(ozet(join(KAYNAK, d)), o[d], d + ' tablette değişmiş: node src/makine/kopyala.js'); } });
test('ağ: kart bulunur, kart olmayan adres ve dış adres reddedilir', async () => {
  const n = await kart(), m = makine(), g = []; assert.equal((await m.tara((q) => g.push(q), { hosts: ['127.0.0.1'], port: n.port })).length, 1); assert.equal(g[0].ad, 'plazma'); assert.equal(g[0].wsPort, n.port);
  await assert.rejects(m.bul('127.0.0.1:9'), /cevap vermiyor/); assert.throws(() => ag.get('http://8.8.8.8/'), /yerel ağ/); assert.throws(() => ag.get('http://10.evil.com/'), /yerel ağ/); await assert.rejects(m.bul('a b'), /gibi yaz/);
});
test('bağlanır, alanı okur, kartı oynatan satır göndermez', async () => { const n = await kart(), m = await bagla(n); assert.deepEqual(m.eksen.x, { min: -1750, max: 0 }); assert.deepEqual(m.sifir, [-900, 650, -40]); assert.deepEqual(m.konum, [50, 50, 10]); assert.ok(n.board.lines.every((l) => l === '$I' || l.startsWith('$/axes/')), n.board.lines.join('|')); });
test('durum gelmeyince düğmeler kapanır, basılı jog durur', async () => { const n = await kart(), m = await bagla(n); assert.ok(m.surekli('X', 1)); n.bayt.length = 0; const r = n.board._report; n.board._report = () => {}; await olana(() => n.bayt.includes(0x85), 1500, 'jog iptali'); await bekle(1600); assert.equal(m.izin('jog'), false); assert.equal(m.kontroller(P)[0].ok, false); n.board._report = r; });
test('ayarsız açılan kartta jog ve kesim kapalı', async () => { const n = await kart(), m = await bagla(n); n.board.inject('[MSG:Machine: Default (Test Drive)]'); await olana(() => m.session.noConfig); assert.equal(m.izin('jog'), false); assert.ok(m.kontroller(P).some((k) => k.id === 'ayarsiz')); await assert.rejects(m.basla({ text: G, ad: 'a' }), /ayarsız/); });
test('kopunca kendisi yeniden bağlanır', async () => { const n = await kart(), m = await bagla(n); n.dropClient(); await olana(() => !m.bagli); await olana(() => m.bagli, 6000); });
test('adım jog, hız yüzdesi, sıfırlama, sıfıra git', async () => {
  const n = await kart(), m = await bagla(n), L = n.board.lines; L.length = 0; assert.ok(m.adim('X', 1, 10, 1500)); await olana(() => L.length); assert.equal(L[0], '$J=G91 G21 X10.000 F1500'); await olana(() => m.session.settled());
  m.sifirla('xy'); await olana(() => m.konum?.[0] === 0 && m.konum[1] === 0); assert.equal(m.konum[2], 10); await olana(() => m.session.settled()); m.adim('Y', 1, 100); await olana(() => m.konum[1] === 100 && m.session.settled());
  L.length = 0; await m.sifiraGit(); await olana(() => m.konum[1] === 0 && m.session.settled()); assert.deepEqual(L, ['$J=G53 G90 G21 Z-1 F600', '$J=G90 G21 X0 Y0 F3000']);
  L.length = 0; await m.cevreDolas(m.dondur(G)); assert.ok(L.length >= 5 && L.every((l) => l.startsWith('$J='))); assert.ok(!L.some((l) => /M3|G0 /.test(l)));
});
test('DUR: boşta torcu kapatır, jogda iptal, home\'da sıfırlar', async () => {
  const n = await kart(), m = await bagla(n), L = n.board.lines; L.length = 0; assert.equal(m.dur(), true); await olana(() => L.includes('M3 S0')); assert.ok(!n.bayt.includes(0x21)); await olana(() => m.session.settled());
  m.surekli('X', 1); n.bayt.length = 0; m.dur(); await olana(() => n.bayt.includes(0x85)); await olana(() => m.session.settled() && m.izin('home')); m.home(); await olana(() => m.durum === 'Home'); n.bayt.length = 0; m.dur(); await olana(() => n.bayt.includes(0x18)); await olana(() => m.durum === 'Alarm'); assert.equal(m.izin('jog'), false); assert.equal(m.homed, false);
});
test('odak gidince jog durur, kesim durmaz', async () => { const n = await kart(), m = await bagla(n); m.surekli('Y', 1); n.bayt.length = 0; m.odakGitti(); await olana(() => n.bayt.includes(0x85)); await olana(() => m.session.settled()); await m.basla({ text: G, ad: 'a' }); n.bayt.length = 0; m.odakGitti(); await bekle(100); assert.deepEqual(n.bayt, []); await olana(() => m.runner.state === 'done', 15000); });
test('karta yorum gitmez, hareketler ve satır sırası aynı kalır', () => { assert.match(G, /;/); assert.doesNotMatch(YG, /[;(]/); assert.equal(YG.split('\n').length, G.split('\n').length); const oz = (q) => interpret(q).lines.map((l) => [l.motion, l.to, l.feed]); assert.deepEqual(oz(YG), oz(G)); });
test('kesim baştan sona: karta giden dosya G-code ile aynı (yorumsuz), kayıt biter', async () => {
  const n = await kart(), m = await bagla(n), ms = []; m.addEventListener('mesaj', (e) => ms.push(e.detail.metin)); await m.basla({ text: G, ad: 'plaka', meta: { kayma: [1, 2] } }); assert.equal(Buffer.from(n.board.files.get('tablet-is.nc')).toString(), YG); assert.ok(m.mesgul); assert.equal(m.izin('jog'), false); assert.throws(() => m.kes(), /kesilmez/); await assert.rejects(m.basla({ text: G, ad: 'b' }), /sürüyor/);
  await olana(() => m.runner.state === 'done', 15000); assert.ok(ms.includes('Kesim bitti')); assert.equal(m.yarim, null);
});
test('kuru çalıştırmada torç hiç açılmaz, yarım kalınca devam sorulmaz', async () => { const n = await kart(), m = await bagla(n); await m.basla({ text: G, ad: 'a', kuru: true }); const t = Buffer.from(n.board.files.get('tablet-is.nc')).toString(); assert.ok(!/S\s*[1-9]/.test(t)); assert.match(t, /G38\.2/); assert.ok(m.kuru); m.dur(); await olana(() => !m.mesgul); assert.equal(m.yarim, null); });
test('masadan taşan iş başlamaz', async () => { const n = await kart(), m = await bagla(n); n.board.wco = [-50, 650, -40]; n.board._wcoDirty = true; await olana(() => m.sifir[0] === -50); assert.match(m.kontroller(P).find((k) => k.id === 'bounds').text, /taşıyor/); await assert.rejects(m.basla({ text: G, ad: 'a' }), /taşıyor/); assert.equal(n.board.files.size, 0); });
test('eksik yüklenen dosya çalıştırılmaz', async () => { const n = await kart(), m = await bagla(n); n.opts.truncate = 7; await assert.rejects(m.basla({ text: G, ad: 'a' }), /doğrulanamadı/); assert.ok(!n.board.lines.some((l) => l.startsWith('$SD/Run'))); assert.equal(m.mesgul, false); n.opts.truncate = 0; n.opts.failUpload = true; await olana(() => m.session.settled()); await assert.rejects(m.basla({ text: G, ad: 'a' }), /yüklenemedi/); });
test('$SD/List hiç cevap vermese de yükleme doğrulanır (gerçek kartta 6 sn sürüyor)', async () => { const n = await kart(), m = await bagla(n), w = n.board.write.bind(n.board); n.board.write = (d) => { if (!String.fromCharCode(...d).includes('$SD/List')) w(d); }; await m.basla({ text: G, ad: 'a' }); assert.ok(m.mesgul); assert.ok(n.requests.some((r) => String(r.url ?? r).includes('/sd/tablet-is.nc'))); m.dur(); await olana(() => !m.mesgul); });
test('anlık hız yalnız kesimde değişir', async () => { const n = await kart({ satir: 15 }), m = await bagla(n); assert.equal(m.hiz(10), false); await m.basla({ text: G, ad: 'a' }); assert.ok(m.hiz(10)); await olana(() => m.session.status.ov[0] === 110); m.hiz(-10); m.hiz(-10); await olana(() => m.session.status.ov[0] === 90); m.hiz(0); await olana(() => m.session.status.ov[0] === 100); m.dur(); await olana(() => !m.mesgul); });
test('duraklat torcu söndürür, kaldığı yerden devam eder', async () => {
  const n = await kart({ satir: 60 }), m = await bagla(n); await m.basla({ text: G, ad: 'plaka', meta: { kayma: [3, 4], kerf: 1.5 } }); const kes = (i) => /^G[123] .*X/.test(n.board.job?.lines[i] ?? ''); await olana(() => { const i = n.board.job?.line; return i > 60 && kes(i - 3) && kes(i - 2) && kes(i - 1) && kes(i); }, 9000, 'kesim ortası'); await m.duraklat(); await olana(() => n.bayt.includes(0x21) && n.bayt.includes(0x18)); await olana(() => m.izin('jog') && m.session.settled());
  const y = m.yarim; assert.equal(y.neden, 'pause'); assert.equal(y.belirsiz, false); assert.equal(y.dur.kind, 'cut'); assert.ok(y.noktadan); n.board.lineMs = 15; await m.devam('point'); const t = Buffer.from(n.board.files.get('tablet-devam.nc')).toString(); assert.doesNotMatch(t, /[;(]/); assert.match(m.log.entry.meta.text, /./); assert.equal(m.log.entry.meta.text, t); assert.match(t, /G38\.2/); { const T = interpret(t); for (const c of T.contours) { const [inis, ...kesim] = T.lines.slice(c.torchOnLine, c.torchOffLine).filter((l) => l.motion); assert.deepEqual(inis.from.slice(0, 2), inis.to.slice(0, 2)); assert.ok(kesim.length && kesim.every((l) => l.from[2] === inis.to[2] && l.to[2] === inis.to[2]), 'devamda alçalarak giriş'); } } assert.deepEqual(m.log.entry.meta.kayma, [3, 4]); await olana(() => m.runner.state === 'done', 15000); assert.equal(m.yarim, null);
});
test('devamda sıfır kaymışsa onaysız başlamaz', async () => { const n = await kart({ satir: 20 }), m = await bagla(n); await m.basla({ text: G, ad: 'a' }); await bekle(500); m.dur(); await olana(() => m.izin('zero') && m.session.settled()); m.sifirla('xy'); await olana(() => m.sifirKaydi); await assert.rejects(m.devam('contour', 0), /sıfır/); m.sifirOnayla(); assert.equal(m.sifirKaydi, null); m.yarimBirak(); assert.equal(m.yarim, null); });
test('kesimde Wi-Fi kopar, gelince iş izlenmeye devam eder', async () => { const n = await kart({ satir: 60 }), m = await bagla(n); await m.basla({ text: G, ad: 'a' }); await bekle(200); n.dropClient(); await olana(() => m.runner.linkLost); assert.ok(m.mesgul); await olana(() => m.bagli && !m.runner.linkLost, 6000); assert.equal(m.runner.state, 'running'); await olana(() => m.runner.state === 'done', 15000); });
// ---- bağımsız inceleme bulguları ----
const yeniden = async (n, satirSonra) => { const d = new Depo(), m = await bagla(n, makine(d)); await m.basla({ text: G, ad: 'a' }); await bekle(400); m.log.flush(); m.session.close(); m.runner.dispose(); const k = makine(d); k.baglan(await k.bul('127.0.0.1:' + n.port)); await olana(() => k.runner.state === 'running'); await k.duraklat(); await olana(() => k.eksen && k.session.settled() && k.yarim && k.izin('jog'), 15000); return k; };
test('donmuş hatta DUR: durdu denmez, hat gelince yeniden gider', async () => {
  const n = await kart({ satir: 300 }), m = await bagla(n), ms = []; m.addEventListener('mesaj', (e) => ms.push(e.detail.metin)); await m.basla({ text: G, ad: 'a' }); await bekle(300); n.sagir = true; m.dur(); await bekle(3600); assert.ok(m.durBekliyor && m.kopuk); assert.ok(!ms.includes('Makine durdu')); assert.throws(() => m.kes(), /DUR/);
  await olana(() => !m.session.connected); n.sagir = false; n.bayt.length = 0; await olana(() => n.board.state !== 'Run' && !n.board.job, 9000, 'durdu'); assert.ok(n.bayt.includes(0x18)); await olana(() => !m.durBekliyor); assert.ok(ms.includes('Makine durdu'));
});
for (const ne of ['dur', 'duraklat']) test('delme beklemesinde kart Idle derken ' + ne + ': iş gerçekten biter', async () => {
  const n = await kart({ satir: 20 }), m = await bagla(n), b = n.board, rp = b._report.bind(b), g4 = () => b.job && /^G0?4\b/.test(b.job.lines[b.job.line - 1] ?? ''); b._report = () => { const st = b.state; if (st === 'Run' && g4()) b.state = 'Idle'; rp(); if (b.state === 'Idle' && b.job) b.state = st; };
  await m.basla({ text: G, ad: 'a' }); await olana(() => g4() && b.job.line > 5); b.lineMs = 600; clearTimeout(b.job.timer); b.job.timer = setTimeout(() => b._runJob(), 600); await olana(() => m.durum === 'Idle' && m.mesgul); n.bayt.length = 0; m[ne](); await olana(() => !b.job, 1500, 'iş kapandı'); assert.ok(n.bayt.includes(0x18)); await olana(() => !m.durBekliyor && !m.mesgul);
});
test('devam kartı kontrol ederken DUR ya da sıfırlama: başlamaz', async () => {
  const n = await kart({ satir: 60 }), k = await yeniden(n), g = k.dosyalar.download; k.dosyalar.download = async (u) => { await bekle(300); return g(u); }; const p = k.devam('contour', 0); p.catch(() => {}); await bekle(80); assert.throws(() => k.sifirla('xy')); assert.equal(k.izin('jog'), false); k.dur(); await assert.rejects(p, /DUR/); await bekle(300); assert.equal(n.board.job, null); await olana(() => k.izin('jog')); // kilit açıldı
});
test('Ayrıl: hareketi durdurur; bekleyen DUR sorusuz bırakılmaz', async () => {
  const n = await kart(), m = await bagla(n), c = n.board._command.bind(n.board); n.board._command = (x) => { c(x); if (x.startsWith('$J=')) clearTimeout(n.board._jogTimer); }; m.adim('X', 1, 100); await olana(() => m.durum === 'Jog'); n.bayt.length = 0; m.kes(); await olana(() => n.bayt.includes(0x85), 1000); assert.equal(m.session, null);
  const n2 = await kart({ satir: 200 }), q = await bagla(n2, makine(new Depo(), { reconnectMs: 50 })); await q.basla({ text: G, ad: 'a' }); await bekle(200); n2.dropClient(); await olana(() => !q.bagli); q.dur(); await bekle(150); assert.throws(() => q.kes(), /DUR/); q.kes(true); assert.equal(q.session, null);
});
test('başka cihazın kesimi sürerken Ayrıl: karta dokunmaz', async () => { const n = await kart({ satir: 100 }), m = await bagla(n); n.board.files.set('tablet.nc', new TextEncoder().encode(G)); n.board.foreignCommand('$SD/Run=tablet.nc'); await olana(() => m.durum === 'Run'); n.bayt.length = 0; m.kes(); await bekle(300); assert.deepEqual(n.bayt, []); assert.equal(n.board.state, 'Run'); });
test('alarmdan sonra ayrılıp bağlanmak ya da programı açmak Home şartını kaldırmaz', async () => { const n = await kart(), d = new Depo(), m = await bagla(n, makine(d)); n.board.alarm(3); await olana(() => m.durum === 'Alarm'); m.kilitAc(); await olana(() => m.durum === 'Idle' && m.session.settled()); m.kes(); await bagla(n, m); assert.equal(m.homed, false); m.kes(); const k = await bagla(n, makine(d)); assert.equal(k.homed, false); k.home(); await olana(() => k.homed, 9000); k.kes(); await bagla(n, k); assert.equal(k.homed, true); });
test('kart henüz oturmamışken Başlat: bekler, hata vermez', async () => {
  const n = await kart({ satir: 20 }), m = await bagla(n); m.session.sendLine('$I'); assert.equal(m.session.settled(), false); await m.basla({ text: G, ad: 'a' }); await olana(() => m.runner.state === 'running');
});
test('önceki kesimin anlık hızı yeni kesime taşınmaz', async () => {
  const n = await kart({ satir: 20 }), m = await bagla(n); n.board.feedOv = 120; await m.basla({ text: G, ad: 'a' }); await olana(() => m.runner.state === 'running'); assert.equal(n.board.feedOv, 100);
});
test('kart beklenirken DUR: kesim başlamaz', async () => {
  const n = await kart({ satir: 20 }), m = await bagla(n); m.session.sendLine('$I'); const p = m.basla({ text: G, ad: 'a' }); p.catch(() => {}); m.dur(); await assert.rejects(p, /DUR/); await bekle(300); assert.equal(m.mesgul, false); assert.notEqual(n.board.state, 'Run');
});
for (const [ad, ayar] of [['kısa', {}], ['uzun', { reconnectMs: 50 }]]) test(ad + ' kopmada DUR: durdu sayılmaz, bağlantı gelince kendiliğinden gider', async () => {
  const n = await kart({ satir: 80 }), m = await bagla(n, makine(new Depo(), ayar)); await m.basla({ text: G, ad: 'a' }); await bekle(200); n.dropClient(); await olana(() => !m.bagli); assert.equal(m.dur(), false); assert.ok(m.durBekliyor); await bekle(150); assert.notEqual(m.runner.interruption?.reason, 'stop'); assert.ok(m.kopuk); assert.equal(n.board.state, 'Run');
  n.bayt.length = 0; await olana(() => m.bagli, 6000); await olana(() => n.bayt.includes(0x21) && n.bayt.includes(0x18), 4000, 'DUR gitti'); await olana(() => m.durum === 'Idle' && !m.mesgul && !m.durBekliyor); assert.equal(m.kopuk, false); assert.equal(m.yarim.neden, 'stop');
});
test('uzun kopmada yer belirsiz: noktadan devam verilmez', async () => { const n = await kart({ satir: 60 }), m = await bagla(n, makine(new Depo(), { reconnectMs: 50 })); await m.basla({ text: G, ad: 'a' }); await bekle(300); n.dropClient(); await olana(() => m.runner.state === 'interrupted'); assert.equal(m.yarim.neden, 'usb'); assert.ok(m.yarim.belirsiz); assert.equal(m.yarim.noktadan, false); });
test('program kesimde kapanıp açılır: işe yeniden bağlanır; karttaki iş başkaysa devam reddedilir', async () => {
  const n = await kart({ satir: 60 }), d = new Depo(), m = await bagla(n, makine(d)); await m.basla({ text: G, ad: 'a' }); await bekle(300); m.log.flush(); m.session.close(); m.runner.dispose();
  const k = makine(d); k.baglan(await k.bul('127.0.0.1:' + n.port)); await olana(() => k.runner.state === 'running'); assert.ok(k.runner.reattached); n.board.files.set('tablet-is.nc', new TextEncoder().encode('baska')); await k.duraklat(); await olana(() => k.eksen && k.session.settled(), 15000); await assert.rejects(k.devam('contour', 0), /bu programın işi değil/);
});
// ---- 0.4: sıfır, sac açısı, makro, dosya, alarm ----
const G10 = (L) => L.filter((l) => l.startsWith('G10')), git = async (m, n, x, y) => { n.board.mpos[0] = x; n.board.mpos[1] = y; await olana(() => m.session.status.mpos[0] === x && m.session.status.mpos[1] === y, 3000, 'konum'); };
async function acili(n, m, dx = 600, dy = 6) { m.kose = () => 'fl'; const p = [...m.session.status.mpos]; m.koseIsaretle(); await olana(() => m.kenarUzak === 0 && m.session.settled(), 4000, 'köşe'); await git(m, n, p[0] + dx, p[1] + dy); const o = m.kenarOlc(); m.aciKabul(o); return o; }
test('tablanın köşesi sıfır olur, torç kımıldamaz', async () => {
  const n = await kart(), m = await bagla(n), L = n.board.lines; assert.throws(() => m.sifirTabla(), /köşe/i);
  for (const [k, x, y] of [['fl', -1750, 0], ['fr', 0, 0], ['bl', -1750, 3150], ['br', 0, 3150]]) { m.kose = () => k; L.length = 0; const once = [...n.board.mpos]; m.sifirTabla(); await olana(() => m.sifir[0] === x && m.sifir[1] === y && m.session.settled(), 4000, k); assert.deepEqual(G10(L), [`G10 L2 P1 X${x} Y${y}`]); assert.deepEqual(n.board.mpos, once); }
});
test('sac açısı: köşe ve kenar noktasından ölçülür, yakın ve çok eğik nokta reddedilir', async () => {
  const n = await kart(), m = await bagla(n); m.kose = () => 'fl'; assert.throws(() => m.kenarOlc(), /köşe/i); m.koseIsaretle(); await olana(() => m.kenarUzak === 0 && m.session.settled());
  await git(m, n, -650, 700); assert.equal(m.kenarUzak, 200); assert.throws(() => m.kenarOlc(), /300/); await git(m, n, -850, 1100); assert.throws(() => m.kenarOlc(), /büyük/); await git(m, n, -450, 750); assert.equal(m.kenarOlc().dikkat, true);
  await git(m, n, -450, 704); const o = m.kenarOlc(); assert.equal(o.dikkat, false); assert.ok(Math.abs(o.deg - 0.573) < 0.001); assert.equal(m.aci.durum, 'yok'); m.aciKabul(o); assert.equal(m.aci.durum, 'tamam'); assert.equal(m.derece, o.deg);
});
test('sac açısı: karta giden iş döner, kuru çalıştırma da; dönmüş iş geri çevrilince aslı çıkar', async () => {
  const n = await kart(), m = await bagla(n), o = await acili(n, m); for (const kuru of [false, true]) {
    await m.basla({ text: G, ad: 'a', kuru }); const t = interpret(Buffer.from(n.board.files.get('tablet-is.nc')).toString()), nok = (q) => q.lines.filter((l) => l.motion && l.to[0] !== null && l.words.some((w) => /[XY]/.test(w.letter))).map((l) => l.to.slice(0, 2)), a = nok(P), b = nok(t);
    assert.equal(b.length, a.length); b.forEach((q, i) => { const g = dondurNokta(q, -o.deg); assert.ok(Math.hypot(g[0] - a[i][0], g[1] - a[i][1]) < 0.002, i + ''); }); assert.equal(m.log.entry.meta.aci, o.deg); await olana(() => m.runner.state === 'done', 15000); await olana(() => m.izin('macro') && m.session.settled());
  }
});
test('sac açısı: çevre dönmüş dikdörtgeni gezer; alan dışıysa hiç başlamaz', async () => {
  const n = await kart(), m = await bagla(n), o = await acili(n, m), L = n.board.lines, is = m.dondur(G); L.length = 0; await m.cevreDolas(is); const j = L.filter((l) => /X/.test(l)).map((l) => /X(-?[\d.]+) Y(-?[\d.]+)/.exec(l).slice(1).map(Number)), k = is.kutu; assert.equal(j.length, 5);
  const b = dondurNokta([k.max[0], k.max[1]], o.deg); assert.ok(Math.hypot(j[2][0] - b[0], j[2][1] - b[1]) < 0.002); await olana(() => m.session.settled());
  const u = await bagla(await kart()); u.kose = () => 'fr'; u.sifirTabla(); await olana(() => u.sifir[0] === 0 && u.session.settled()); await assert.rejects(u.cevreDolas(u.dondur(G)), /taşıyor/);
});
test('sıfır ya da köşe değişince açı eskir: kesim ve çevre başlamaz; açısız devam açar', async () => {
  const n = await kart(), m = await bagla(n); await acili(n, m); m.kose = () => 'fr'; assert.equal(m.aci.durum, 'eski'); m.kose = () => 'fl'; assert.equal(m.aci.durum, 'tamam'); const is = m.dondur(G); m.sifirla('xy'); await olana(() => m.aci.durum === 'eski' && m.session.settled());
  assert.equal(m.derece, 0); await assert.rejects(m.basla({ text: G, ad: 'a' }), /açısı eski/); await assert.rejects(m.basla({ text: G, ad: 'a', kuru: true }), /açısı eski/); await assert.rejects(m.cevreDolas(is), /açısı eski/); assert.ok(!n.board.files.has('tablet-is.nc')); assert.ok(m.kontroller(null).every((k) => k.id !== 'aci'));
  m.aciSil(); await m.basla({ text: G, ad: 'a' }); assert.equal(Buffer.from(n.board.files.get('tablet-is.nc')).toString(), YG);
});
test('açı kart başına saklanır, bozuk kayıt yok sayılır; ölçüm sırasında sıfır değişirse kabul edilmez', async () => {
  const n = await kart(), d = new Depo(), m = await bagla(n, makine(d)), o = await acili(n, m); m.kes(); const k = makine(d); k.kose = () => 'fl'; await bagla(n, k); assert.equal(k.derece, o.deg); k.koseIsaretle(); await olana(() => k.kenarUzak === 0 && k.session.settled()); assert.equal(k.aci.durum, 'yok');
  await git(k, n, n.board.mpos[0] - 0 + 500, n.board.mpos[1]); const p = k.kenarOlc(); k.sifirla('xy'); await olana(() => k.kenarUzak === null && k.session.settled()); assert.throws(() => k.aciKabul(p), /sıfır değişti/); assert.throws(() => k.kenarOlc(), /köşe/i);
  const c = [...d.m.keys()].find((x) => x.startsWith('sac-aci')) ?? 'sac-aci:127.0.0.1:' + n.port; d.setItem(c, '{"p1":[1],"deg":"x"}'); k.kes(); const z = await bagla(n, makine(d)); assert.equal(z.aci.durum, 'yok');
});
test('alarm açıyı ölçmeyi yarıda bırakır: köşe yeniden işaretlenir', async () => { const n = await kart(), m = await bagla(n); m.kose = () => 'fl'; m.koseIsaretle(); await olana(() => m.kenarUzak === 0); n.board.alarm(3); await olana(() => m.durum === 'Alarm'); m.kilitAc(); await olana(() => m.durum === 'Idle' && m.session.settled()); assert.equal(m.kenarUzak, null); assert.throws(() => m.koseIsaretle(), /Home/); });
test('açılı kesim yarım kalınca devam aynı açıyla sürer, ikinci kez dönmez', async () => {
  const n = await kart({ satir: 60 }), m = await bagla(n); await acili(n, m); await m.basla({ text: G, ad: 'a' }); const asil = Buffer.from(n.board.files.get('tablet-is.nc')).toString(); await bekle(900); await m.duraklat(); await olana(() => m.yarim && m.izin('macro') && m.session.settled(), 9000); n.board.lineMs = 5; await m.devam('contour', 0);
  const x = (t) => interpret(t).contours.map((c, _, l) => c).length, t = Buffer.from(n.board.files.get('tablet-devam.nc')).toString(), kes = (q) => q.split('\n').filter((l) => /^G[123] .*X/.test(l)); assert.equal(x(t), x(asil)); assert.deepEqual(kes(t), kes(asil));
});
test('hazır makrolar tabletinkiyle aynı', () => { assert.deepEqual(HAZIR_MAKROLAR, tabletMakrolari()); });
test('makro listesi: ekle, düzelt, sil, geri getir; kurallar', () => {
  const d = new Depo(), k = new Makrolar(d), ilk = k.liste; assert.equal(ilk.length, 10); assert.deepEqual(k.liste, ilk); k.kaydet({ name: 'Park', gcode: 'G90 G0 X10 Y10' }); assert.equal(k.liste.length, 11); k.kaydet({ ...k.liste[10], name: 'Park 2' }); assert.equal(k.liste[10].name, 'Park 2'); k.sil(ilk[0].id); assert.equal(k.eksik.length, 1); k.hazirlariGetir(); assert.equal(k.eksik.length, 0);
  for (const g of ['', 'M3 S1000', 'M3 S1000\nG4 P1\nM5', '$SD/Run=/sd/a.nc', 'G0 X1 ?']) assert.ok(makroDenetle({ name: 'a', gcode: g }), g); assert.equal(makroDenetle({ name: 'a', gcode: 'M3 S1000\nG4 P1\nM3 S0' }), null); for (const [name, gcode] of HAZIR_MAKROLAR) assert.equal(makroDenetle({ name, gcode }), null, name); d.setItem('makrolar', '{bozuk'); assert.equal(k.liste.length, 10);
});
test('makro sırayla koşar, bu arada jog ve kesim kapalı', async () => {
  const n = await kart(), m = await bagla(n), L = n.board.lines; L.length = 0; const p = m.makro({ name: 'a', gcode: 'G91 G0 Z5 ; yukarı\nG90' }); assert.equal(m.izin('jog'), false); await assert.rejects(m.basla({ text: G, ad: 'a' }), /Makro|hazır/); await p; assert.deepEqual(L, ['G91 G0 Z5', 'G90']); assert.equal(m.makroda, false); await olana(() => m.izin('jog'));
});
const TORC = { name: 't', gcode: 'M3 S1000\nG4 P5\nM3 S0' }, takili = (n) => { const c = n.board._command.bind(n.board); n.board._command = (x) => { if (x.startsWith('G4')) { n.board.lines.push(x); return; } c(x); }; };
test('torç açan makroda DUR kartı sıfırlar; odak gidince makro kesilmez; Ayrıl sorusuz olmaz', async () => {
  const n = await kart(), m = await bagla(n); takili(n); const p = m.makro(TORC); await olana(() => n.board.lines.includes('G4 P5')); n.bayt.length = 0; m.odakGitti(); await bekle(80); assert.ok(m.makroda); assert.throws(() => m.kes(), /makro/); m.dur(); await olana(() => n.bayt.includes(0x18), 500); await p; await olana(() => !m.durBekliyor); assert.ok(!m.makroda);
  const n2 = await kart(), q = await bagla(n2); takili(n2); q.makro(TORC).catch(() => {}); await olana(() => n2.board.lines.includes('G4 P5')); n2.bayt.length = 0; q.kes(true); await olana(() => n2.bayt.includes(0x18), 500);
});
test('torç açan makro hatada ya da kopmada torcu açık bırakmaz', async () => {
  const n = await kart(), m = await bagla(n), c = n.board._command.bind(n.board); n.board._command = (x) => { if (x.startsWith('G4')) n.board.inject('error:20'); else c(x); }; n.bayt.length = 0; await assert.rejects(m.makro(TORC), /Hata 20/); await olana(() => n.bayt.includes(0x18), 500);
  const n2 = await kart(), q = await bagla(n2); takili(n2); const p = q.makro(TORC); p.catch(() => {}); await olana(() => n2.board.lines.includes('G4 P5')); n2.dropClient(); await assert.rejects(p, /koptu/); assert.ok(q.kopuk); n2.bayt.length = 0; await olana(() => n2.bayt.includes(0x18), 6000); await olana(() => !q.kopuk);
});
test('makinedeki dosyalar: liste, okuma, kesim; aslı değişmez; okurken jog kapalı', async () => {
  const n = await kart(), m = await bagla(n), asil = new TextEncoder().encode(G); n.board.files.set('çok güzel.nc', asil); n.board.files.set('config.yaml', asil); n.board.files.set('tablet-is.nc', asil); const p = m.dosyaListe(); assert.equal(m.izin('jog'), false); const l = await p; assert.deepEqual(l.map((f) => f.name), ['çok güzel.nc']); assert.ok(m.izin('zero'));
  const t = await m.dosyaOku(l[0]); assert.equal(t.trim(), G.replace(/\r\n/g, '\n').trim()); await m.basla({ text: t, ad: 'x' }); await assert.rejects(m.dosyaListe(), /boşta/); assert.deepEqual(n.board.files.get('çok güzel.nc'), asil); await olana(() => m.runner.state === 'done', 15000);
  await olana(() => m.izin('macro') && m.session.settled()); await assert.rejects(m.dosyaOku({ name: 'yok.nc', size: 5 }), /okunamadı/); assert.equal(m.okuyor, false);
});
test('alarm: ad, neden, çözüm; ciddi alarmda önce sıfırlama', async () => {
  const n = await kart(), m = await bagla(n); assert.equal(m.alarm, null); assert.throws(() => m.alarmSifirla()); n.board.alarm(1); await olana(() => m.alarm); assert.match(m.alarm.baslik, /^ALARM 1: ./); assert.ok(m.alarm.neden && m.alarm.cozum); assert.equal(m.alarm.sifirla, true); n.bayt.length = 0; m.alarmSifirla(); await olana(() => n.bayt.includes(0x18)); assert.equal(m.alarm?.sifirla ?? false, false); await bekle(200); m.home(); await olana(() => m.durum === 'Idle', 5000); assert.equal(m.sifirlandi, false);
});
// ---- bağımsız inceleme bulguları (0.4) ----
const ara = (n, f) => { const b = n.board, c = b._command.bind(b); b._command = (x) => { if (!f(x, c)) c(x); }; }, G4tut = (n) => ara(n, (x) => x.startsWith('G4') && (n.board.lines.push(x), true)), dinle = (m) => { const l = []; m.addEventListener('mesaj', (e) => l.push(e.detail.metin)); return l; };
test('alarmdan sonra $HZ makrosu Home sayılmaz; $H sayılır', async () => {
  const n = await kart(), m = await bagla(n); n.board.alarm(3); await olana(() => m.durum === 'Alarm'); m.kilitAc(); await olana(() => m.durum === 'Idle' && m.session.settled()); assert.equal(m.homed, false); await m.makro({ name: 'a', gcode: '$HZ' }); await bekle(300); assert.ok(n.board.lines.includes('$HZ')); assert.equal(m.homed, false); await assert.rejects(m.basla({ text: G, ad: 'a' }), /Home/);
  m.home(); await olana(() => m.homed, 5000);
});
test('hat donarken torç makrosu: M3 S0 gönderilemezse gelince kart sıfırlanır', async () => {
  const n = await kart(), m = await bagla(n), b = n.board, l = dinle(m), e = b._emit; let tut = null; b._emit = (x) => { if (tut) tut.push(x); else e(x); };
  ara(n, (x) => { if (!x.startsWith('G4')) return false; b.lines.push(x); const rp = b._report; b._report = () => {}; tut = []; setTimeout(() => b._say('ok'), 300); setTimeout(() => { const t = tut; tut = null; t.forEach(e); setTimeout(() => { b._report = rp; }, 60); }, 2000); return true; });
  n.bayt.length = 0; const p = m.makro(TORC); await bekle(1800); assert.equal(m.bagli, false); assert.ok(m.kopuk, 'uyarı görünmeli'); await assert.rejects(p, /dondu/); await olana(() => n.bayt.includes(0x18), 3000); assert.ok(l.some((q) => /torç kapatıldı/.test(q))); await olana(() => !m.kopuk && !m.makroda);
});
test('makro sürerken kart dışarıdan sıfırlanırsa makro biter', async () => { const n = await kart(), m = await bagla(n); G4tut(n); const p = m.makro(TORC); p.catch(() => {}); await olana(() => n.board.lines.includes('G4 P5')); n.board.externalReset(); await assert.rejects(p, /sıfırlandı/); assert.equal(m.makroda, false); });
test('açı yeniden ölçülünce yarım kesim eski açıyla sorusuz sürmez', async () => {
  const n = await kart({ satir: 60 }), m = await bagla(n), p = [...n.board.mpos], ilk = await acili(n, m); await m.basla({ text: G, ad: 'a' }); await bekle(900); await m.duraklat(); await olana(() => m.yarim && m.izin('macro') && m.session.settled(), 9000); assert.equal(m.aciKaydi, null); n.board.lineMs = 5; await git(m, n, p[0], p[1]); await acili(n, m, 600, 40);
  assert.equal(m.sifirKaydi, null); assert.equal(m.aciKaydi.eski, ilk.deg); assert.ok(m.aciKaydi.yeni > 3); await assert.rejects(m.devam('contour', 0), /Sac açısı/); m.aciOnayla(); assert.equal(m.aciKaydi, null); await m.devam('contour', 0); assert.equal(m.log.entry.meta.aci, ilk.deg);
});
test('köşe işaretlendikten sonra köşe değişirse kenar ölçülmez', async () => { const n = await kart(), m = await bagla(n); m.kose = () => 'fl'; const p = [...n.board.mpos]; m.koseIsaretle(); await olana(() => m.kenarUzak === 0 && m.session.settled()); await git(m, n, p[0] + 600, p[1] + 6); const o = m.kenarOlc(); m.kose = () => 'bl'; assert.equal(m.kenarUzak, null); assert.throws(() => m.kenarOlc(), /köşesi değişti/); assert.throws(() => m.aciKabul(o), /sıfır değişti/); });
test('tek başına S de torç açar; M5 yanarken gelirse yakalanır; bozuk kip görülür', async () => {
  for (const g of ['S1000', 'G1 X50 F1000 S1000', 'M3 S0\nS500']) { assert.ok(torcAcar(g), g); assert.match(makroDenetle({ name: 'a', gcode: g }), /M3 S0/); } for (const g of ['$S1=5', 'M3 S0', 'G0 X1', 'S0']) assert.equal(torcAcar(g), false, g);
  assert.ok(m5leKapatir('M3 S1000\nG1 X5\nM5\nM3 S0')); assert.equal(m5leKapatir('M5\nM3 S1000\nG1 X5\nM3 S0\nM5\nM30'), false); assert.equal(m5leKapatir(G), false); assert.ok(kipBozuk('G91\nG0 X1')); assert.ok(kipBozuk('G55')); assert.equal(kipBozuk('G91 G0 Z5\nG90'), false); assert.equal(kipBozuk('$J=G91 X1'), false);
  const n = await kart(), m = await bagla(n); G4tut(n); m.makro({ name: 't', gcode: 'S1000\nG4 P5\nM3 S0' }).catch(() => {}); await olana(() => n.board.lines.includes('G4 P5')); n.bayt.length = 0; m.dur(); await olana(() => n.bayt.includes(0x18), 500);
});
test('makro hareket bitene kadar sürer: yabancı iş denmez, Ayrıl durdurur', async () => {
  const n = await kart(), m = await bagla(n), b = n.board, l = dinle(m); ara(n, (x, c) => { if (!/G0 X/.test(x)) return false; c(x); b.state = 'Run'; b._t = setTimeout(() => { b.state = 'Idle'; }, 1200); return true; });
  const t = Date.now(); await m.makro({ name: 'a', gcode: 'G90 G0 X0 Y0' }); assert.ok(Date.now() - t > 1000); assert.ok(!l.some((q) => /başka bir cihaz/.test(q)), l.join()); m.makro({ name: 'a', gcode: 'G90 G0 X0 Y0' }).catch(() => {}); await olana(() => m.durum === 'Run'); assert.ok(m.riskli); assert.throws(() => m.kes(), /makro/); n.bayt.length = 0; m.kes(true); await olana(() => n.bayt.includes(0x18), 500);
});
test('G55 kullanan dosya kesilmez', async () => { const n = await kart(), m = await bagla(n); await assert.rejects(m.basla({ text: G.replace(/^/, 'G55\n'), ad: 'a' }), /G55/); assert.ok(m.kontroller(P, true).every((k) => k.ok)); });
test('DUR ya da G91 ile biten makro kartı göreli kipte bırakmaz', async () => {
  const n = await kart(), m = await bagla(n), L = n.board.lines, KIP = 'G90 G21 G94 G54'; ara(n, (x, c) => { if (!x.startsWith('G4')) return false; L.push(x); setTimeout(() => n.board._say('ok'), 300); return true; }); L.length = 0; m.makro({ name: 'a', gcode: 'G91\nG4 P5\nG90' }).catch(() => {}); await olana(() => L.includes('G4 P5')); m.dur(); await olana(() => L.includes(KIP), 3000);
  await olana(() => m.izin('macro') && m.session.settled()); L.length = 0; await m.makro({ name: 'a', gcode: 'G91\nG0 Z1' }); await olana(() => L.at(-1) === KIP);
});
test('açı öbür karta taşınmaz', async () => { const n = await kart(), d = new Depo(), m = await bagla(n, makine(d)); await acili(n, m); m.kes(); const n2 = await kart(), k = makine(d); k.kose = () => 'fl'; await bagla(n2, k); assert.equal(k.aci.durum, 'yok'); });
test('ayarlar okunurken jog basışı sessizce kaybolmaz: söylenir, sonradan hareket etmez', async () => { const n = await kart(), m = makine(), l = dinle(m); m.baglan(await m.bul('127.0.0.1:' + n.port)); await olana(() => n.board.lines.some((q) => q.startsWith('$/axes/')) && !m.session.settled() && m.izin('jog'), 8000, 'okuma'); assert.equal(m.adim('X', 1, 10, 1500), false); assert.ok(l.some((q) => /bir daha bas/.test(q))); await olana(() => m.eksen); await bekle(200); assert.ok(!n.board.lines.some((q) => q.startsWith('$J'))); });
describe('makine', { concurrency: 12 }, () => { for (const [ad, f] of liste) tek(ad, f); });
