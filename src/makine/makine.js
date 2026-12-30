// Makine oturumu: bağlantı, jog, sıfırlama, DUR, kesim, devam. Ekrandan bağımsız; mantık tabletin modüllerinde.
import { Session } from './tablet/session.js';
import { KartBaglanti } from './baglanti.js';
import { checkUploadReply, uploadUrl } from './tablet/fluidnc/wifi-files.js';
import { parseEsp800 } from './tablet/fluidnc/parse.js';
import { alarmLine, alarmInfo, pressedPins } from './tablet/fluidnc/alarms.js';
import { readAxes, cornerZeroLine } from './tablet/fluidnc/axes.js';
import { scanNetwork } from './tablet/net/scan.js';
import { hostsInSubnet, subnetsToScan } from './tablet/net/subnet.js';
import { effectiveFeed } from './tablet/jog/jog.js';
import { JobRunner } from './tablet/job/runner.js';
import { JobLog } from './tablet/job/log.js';
import { HomedTracker, precheck, boundsCheckFor, wcoCheck } from './tablet/job/precheck.js';
import { angleState, cornerStillZero, machineXY, measureEdge } from './tablet/job/sheet-angle.js';
import { checkBounds } from './tablet/gcode/limits.js';
import { listSdFiles, readSdFile } from './tablet/fluidnc/sdread.js';
import { dryRunText } from './tablet/gcode/dryrun.js';
import { interpret } from './tablet/gcode/interp.js';
import { yarimBilgi, devamDosyasi } from './devam.js';
import { dondurIs, cevreKoseleri } from './donus.js';
import { cardText } from './tablet/gcode/card-text.js';
import { Kayit } from './kayit.js';
import { makroDenetle, satirlar, torcAcar, kipBozuk, KIP } from './makro.js';

const MESGUL = new Set(['uploading', 'starting', 'running', 'pausing']);
export const JOG_XY = 3000, JOG_Z = 600;
const ACI_ESKI = 'Sac açısı eski: yeniden ölç ya da "Açısız devam" de';
// mm/dk; en çok tabletin denenmiş hızı
const jogHizi = (eksen, hiz) => { const u = eksen === 'Z' ? JOG_Z : JOG_XY; return effectiveFeed(Number.isFinite(hiz) ? Math.min(u, Math.max(10, hiz)) : u, 100); };
const bekle = (ms) => new Promise((t) => setTimeout(t, ms));
const bicim = (n) => String(+n.toFixed(3) || 0);

export class Makine extends EventTarget {
  session = null; runner = null; eksen = null; basili = false; basliyor = false; durBekliyor = false; #durZaman = 0; #durYolda = false; #durSayi = 0; ilerleme = null; #dinleyen = []; #homed = new HomedTracker(); #anahtar = null; #conn = null; #adZaman = 0; #adSayi = 0; #ssSoruldu = false; #eksenZaman = 0; #eksenOkunuyor = false; #ov = null; #yarim = null; #onay = null; #makro = null; #torcSuphe = false; #aci = null; #koseP = null; #isler = new Map(); okuyor = false; sifirlandi = false; #kip = false; #eksenHome = false; #hat = null; #aciOnay = null;
  kose = () => null; // iş sıfırının köşesi (fl, fr, bl, br); ekran verir
  // ag: { get(url, ms) → metin|null, yukle({url, name, data}, ilerleme) → metin, adresler() }
  constructor({ ag, WebSocketImpl = globalThis.WebSocket, depo = globalThis.localStorage, runnerAyar = {} }) {
    super(); Object.assign(this, { ag, WebSocketImpl, depo, runnerAyar }); this.log = new JobLog({ storage: depo }); this.kayit = new Kayit(depo);
    this.dosyalar = {
      upload: async ({ url, name, bytes, onProgress }) => { onProgress?.(0, bytes.length); checkUploadReply(await ag.yukle({ url: uploadUrl(url, name, bytes.length), name: '/' + name, data: bytes }, onProgress)); onProgress?.(bytes.length, bytes.length); },
      download: async (url) => { const t = await ag.get(url, 30000); if (t == null) throw new Error('Dosya karttan okunamadı'); return t; },
    };
  }
  #haber(ad, detail) { this.dispatchEvent(new CustomEvent(ad, { detail })); }
  #mesaj(metin, kotu = false) { this.#haber('mesaj', { metin, kotu }); }
  #dinle(hedef, ad, f) { hedef.addEventListener(ad, f); this.#dinleyen.push(() => hedef.removeEventListener(ad, f)); }

  // ---- bağlantı ----
  // Adres: 192.168.1.50, 192.168.1.50:8080 ya da ad.local
  async bul(adres) {
    const m = /^(?:http:\/\/)?([a-z0-9.-]+?)(?::(\d+))?\/?$/i.exec(String(adres).trim()); if (!m) throw new Error('Adresi 192.168.1.50 gibi yaz');
    const port = Number(m[2] ?? 80), b = parseEsp800(await this.ag.get(`http://${m[1]}:${port}/command?plain=%5BESP800%5D`, 4000));
    if (!b.isFluidNC) throw new Error('Bu adreste kart cevap vermiyor: ' + m[1]);
    return { ip: m[1], port, wsPort: b.wsPort, hostname: b.hostname || null, ad: b.hostname || m[1] };
  }
  // agi: '192.168.1' (boşsa bilgisayarın bütün ağları); ilerleme(bakılan, toplam); birak(): true olunca kalanı sorulmaz
  async tara(bulundu, { hosts, port = 80, agi = '', ilerleme, birak } = {}) {
    const l = hosts ?? (agi ? [agi] : subnetsToScan((await this.ag.adresler()).map((ip) => ({ ip, iface: '' })))).flatMap((q) => hostsInSubnet(q)); let n = 0;
    if (!l.length) throw new Error('Bilgisayar bir ağa bağlı değil');
    const f = (q) => ({ ip: q.ip, port: q.port, wsPort: q.wsPort, hostname: q.hostname || null, ad: q.hostname || q.ip });
    return (await scanNetwork(l, { port, timeoutMs: 1500, probe: async (u, ms) => { if (birak?.()) return null; const t = await this.ag.get(u, ms); ilerleme?.(++n, l.length); return t; }, onFound: (q) => { if (!birak?.()) bulundu?.(f(q)); } })).map(f);
  }
  baglan(m) {
    this.kes(); this.#anahtar = 'home-gerek:' + m.ip + ':' + m.port; this.#homed.alarmSeen = this.depo.getItem(this.#anahtar) === '1'; this.#aciOku('sac-aci:' + m.ip + ':' + m.port);
    const s = this.session = new Session({ id: 'ag', lastIp: m.ip, port: m.port, wsPort: m.wsPort, name: m.ad }, { connectionFactory: ({ ip, port, wsPort }) => new KartBaglanti({ ip, port, wsPort, WebSocketImpl: this.WebSocketImpl, httpGetImpl: (u, ms) => this.ag.get(u, ms), files: this.dosyalar }) });
    // Yarım saniyelik donmada satır hiç gitmeyebilir: tablet yürütücüsü bunu fark etmez, cevabı sonsuza dek beklerdi
    s.macroRunner.sendLine = (l) => { if (!s.sendLine(l)) this.#makroKes(s, 'Bağlantı dondu'); };
    this.kart = m; const r = this.runner = new JobRunner({ session: s, log: this.log, ...this.runnerAyar }); let once = r.state;
    this.#dinle(s, 'change', () => this.#izle());
    this.#dinle(s, 'message', (e) => { if (e.detail.type === 'alarm') this.#mesaj(alarmLine(e.detail.code), true); });
    this.#dinle(r, 'progress', (e) => { this.ilerleme = e.detail.total ? e.detail.done / e.detail.total : 0; this.#haber('change'); });
    this.#dinle(r, 'logerror', () => this.#mesaj('Kesim kaydı yazılamadı: kesim yarım kalırsa devam edilemeyebilir', true));
    this.#dinle(r, 'foreign', (e) => { if (e.detail?.sdFile || !(this.#makro || this.durBekliyor)) this.#mesaj('Makinede başka bir cihazın işi çalışıyor', true); });
    this.#dinle(r, 'power', () => this.#haber('change'));
    this.#dinle(r, 'sample', (e) => { const ov = s.status?.ov?.[0]; if (Number.isFinite(ov) && ov !== this.#ov) { this.#ov = ov; this.log.note({ t: Date.now(), kind: 'ov', ov }); } this.#haber('ornek', e.detail); });
    this.#dinle(r, 'change', () => {
      const st = r.state, kuru = this.log.entry?.meta?.dryRun; if (st !== once) {
        if (st === 'uploading') this.#ov = null; if (st === 'done') { this.#mesaj(kuru ? 'Kuru çalıştırma bitti' : 'Kesim bitti'); if (!kuru) this.#haber('bitti', this.log.entry?.meta ?? {}); } if (st === 'interrupted' && kuru) this.#mesaj('Kuru çalıştırma durdu', true);
        if (st === 'running' && r.reattached && once === 'idle') this.#mesaj('Süren kesime yeniden bağlanıldı'); once = st;
      } this.#haber('change');
    });
    this.kayit.bagla(s, r); s.open(); this.#haber('change');
  }
  // Ayrılınca kart sürüyor olabilir: kesim, kopuk hat ya da doğrulanmamış DUR
  get riskli() { return this.mesgul || this.kopuk || this.durBekliyor || !!this.#makro; }
  get makroda() { return !!this.#makro; }
  // zorla: kullanıcı uyarıyı okuyup onayladı
  kes(zorla = false) {
    const s = this.session; if (!s) return;
    if (this.mesgul && s.live && !zorla) throw new Error('Kesim sürerken bağlantı kesilmez'); if (this.riskli && !zorla) throw new Error('DUR karta ulaşmadı, kesim ya da makro sürüyor olabilir');
    // Bu programın başlattığı hareket sahipsiz kalmasın; başka cihazın kesimine dokunulmaz ('!' torcu yanık bırakır)
    const st = s.status?.state, jog = st === 'Jog' || s.contJogger.active || s.macroRunner.running || !!this.#makro; if (s.connected && !this.mesgul && (jog || st === 'Home')) { s.macroRunner.cancel(); s.contJogger.stop(); s.stepJogger.reset(); s.conn.sendRealtime(st === 'Home' || this.#makro ? 0x18 : 0x85); }
    this.#dinleyen.splice(0).forEach((f) => f()); this.log.flush(); this.kayit.birak(); this.runner.dispose(); s.close(); this.session = this.runner = this.kart = null; this.eksen = null; this.durBekliyor = this.basliyor = this.basili = this.okuyor = this.sifirlandi = this.#torcSuphe = this.#kip = this.#eksenHome = false; this.#makro = this.#aci = this.#koseP = this.#hat = this.#aciOnay = null; this.#conn = null; this.#homed = new HomedTracker(); this.#eksenZaman = 0; this.#haber('change');
  }
  // basili (jog tuşu basılı): karta soru sorulmaz, yoksa cevap beklenirken sürekli jog başlamaz
  // Oturum değişti: home durumu, kart adı, hareket alanı
  #izle() {
    const s = this.session, c = s.conn;
    if (c !== this.#conn) { this.#conn = c; this.#ssSoruldu = false; this.#adSayi = 0; this.#koseP = null; this.#homed.connection(); c?.addEventListener('reset', () => { if (this.#conn !== c) return; this.#homed.reset(); this.#ssSoruldu = false; this.#kip = false; if (s.macroRunner.running) this.#makroKes(s, 'Kart sıfırlandı', true); }); }
    if (s.live) { const o = this.#homed.alarmSeen, st = s.status; if (this.#eksenHome && !this.#makro && st.state !== 'Home') this.#eksenHome = false; this.#homed.status(this.#eksenHome && st.state === 'Home' ? { ...st, state: 'Run' } : st); // makrodaki $HZ yalnız Z'yi bulur, Home sayılmaz
      if (this.#homed.alarmSeen !== o) this.depo.setItem(this.#anahtar, o ? '0' : '1'); } // alarmdan sonra Home şartı kapatıp açınca da sürer
    if (s.live && s.status.state !== 'Alarm') this.sifirlandi = false; if (s.live && !this.homed) this.#koseP = null;
    // Torç açan makro kopmayla yarım kaldı: beklemede kalan satırlar da gitsin diye kart sıfırlanır, torç söner
    if (s.live && this.#torcSuphe) { this.#torcSuphe = false; s.softReset(); this.#mesaj('Makro yarım kalmıştı: kart sıfırlandı, torç kapatıldı', true); }
    if (this.#kip && s.live && !this.#makro && !this.mesgul && !this.durBekliyor && s.settled()) this.#kipYaz();
    const bos = !this.okuyor && !this.basili && !this.basliyor && !this.durBekliyor && !this.mesgul && !s.macroRunner.running && !s.contJogger.active && s.settled(), t = Date.now();
    if (bos && s.boardName == null && this.#adSayi < 3 && t - this.#adZaman > 3000) { this.#adZaman = t; this.#adSayi++; s.sendLine('$I'); } else if (bos && !this.eksen && !this.#eksenOkunuyor && t - this.#eksenZaman > 10000) {
      this.#eksenOkunuyor = true; this.#eksenZaman = t;
      readAxes(s).then((e) => { if (e && this.session === s && s.conn === c) { this.eksen = e; this.#haber('change'); } }).catch(() => {}).finally(() => { this.#eksenOkunuyor = false; });
    } else if (bos && this.eksen && !this.#ssSoruldu && this.kayit.acilisSor) { this.#ssSoruldu = true; if (s.sendLine('$SS')) this.kayit.acilisSoruldu(); } // kartın açılış kaydı: önceki açılışta çökmüş mü
    this.#haber('change');
  }

  // ---- durum ----
  get bagli() { return !!this.session?.live; }
  get durum() { return this.bagli ? this.session.status.state : null; }
  get mesgul() { return !!this.runner && MESGUL.has(this.runner.state); }
  get kuru() { return !!this.log.entry?.meta?.dryRun; }
  get homed() { return this.#homed.homed; }
  get hareketli() { return this.mesgul || ['Run', 'Jog', 'Home'].includes(this.session?.status?.state) || !!this.session?.contJogger.active || !!this.session?.macroRunner.running; }
  // İş konumu; kart sıfırı bildirmediyse null
  get konum() { const s = this.session?.status; return this.bagli && s?.wcoKnown ? s.wpos : null; }
  get sifir() { const s = this.session?.status; return this.bagli && s?.wcoKnown ? s.wco : null; }
  izin(ne) { const s = this.session; return !!s && !this.okuyor && !this.#makro && !this.mesgul && !this.basliyor && !this.durBekliyor && !s.noConfig && !!s.allowed[ne] && (ne === 'jog' || !s.macroRunner.running); }
  #gonder(ne, satir) { if (!this.izin(ne) || !this.session.sendLine(satir)) throw new Error('Makine şu an bu komutu alamaz'); }

  // ---- hareket ----
  adim(eksen, yon, boy, hiz) {
    const oldu = this.izin('jog') && this.session.stepJogger.tap(eksen, yon, boy, jogHizi(eksen, hiz)); if (!oldu && this.#eksenOkunuyor) this.#mesaj('Kartın ayarları okunuyor, bir daha bas'); return oldu; // geç hareket etmesin diye bekletilmez
  }
  surekli(eksen, yon, hiz) { return this.izin('jog') && this.session.contJogger.start(eksen, yon, jogHizi(eksen, hiz)); }
  birak() { this.session?.contJogger.stop(); }
  // Pencere odağı gitti: yalnız jog durur, kesim sürer
  odakGitti() { if (this.session && !this.mesgul) { if (!this.#makro) this.session.macroRunner.cancel(); this.session.safetyStop(); } } // makro yarıda kesilmez: torcu açmışsa yanık kalırdı
  home() { this.#gonder('home', '$H'); }
  kilitAc() { this.#gonder('unlock', '$X'); }
  sifirla(ne) { this.#gonder('zero', 'G10 L20 P1 ' + (ne === 'z' ? 'Z0' : 'X0 Y0')); }
  // Hepsi jog komutu: 0x85 ile anında durur, torca dokunmaz. Önce Z en üste (makine konumuyla: iş Z sıfırı eski olabilir)
  async git(noktalar) {
    if (!this.izin('macro')) throw new Error('Makine şu an bu komutu alamaz'); if (!this.homed) throw new Error('Önce Home yap'); if (!this.eksen?.z) throw new Error('Makine alanı okunamadı');
    const ust = this.eksen.z.max - 1, z = this.session.status.mpos[2], f = effectiveFeed(JOG_XY), l = z < ust ? [`$J=G53 G90 G21 Z${bicim(ust)} F${JOG_Z}`] : [];
    const r = await this.session.macroRunner.run([...l, ...noktalar.map(([x, y]) => `$J=G90 G21 X${bicim(x)} Y${bicim(y)} F${f}`)]);
    const hat = this.#hat; this.#hat = null; if (!r.ok && (hat || r.error !== 'İptal edildi')) throw new Error(hat ?? r.error);
  }
  sifiraGit() { return this.git([[0, 0]]); }
  // is: dondur() çıktısı
  async cevreDolas(is) {
    const l = cevreKoseleri(is), x = l.map((p) => p[0]), y = l.map((p) => p[1]);
    if (this.aci.durum === 'eski' || is.derece !== this.derece) throw new Error(ACI_ESKI);
    if (!this.eksen || !this.sifir || !checkBounds({ min: [Math.min(...x), Math.min(...y)], max: [Math.max(...x), Math.max(...y)] }, this.sifir, this.eksen).ok) throw new Error('İşin çevresi makine alanını taşıyor');
    return this.git(l);
  }
  // Ayardaki köşe, tabletin adlarıyla
  get #tabletKose() { const k = this.kose(); return { bl: 'rl', br: 'rr' }[k] ?? k; }
  // Sıfır, tablanın köşesine yazılır; torç gitmez
  sifirTabla() { if (!this.kose()) throw new Error('Sıfır köşesi seçilmemiş'); const l = cornerZeroLine(this.eksen, this.#tabletKose); if (!l) throw new Error(this.eksen ? 'Sıfır köşesi seçilmemiş' : 'Makine alanı okunamadı'); this.#gonder('zero', l); }

  // Torcun makine koordinatındaki yeri (artık tanıtma)
  torcYeri() { if (!this.izin('zero')) throw new Error('Makine şu an bu komutu alamaz'); if (!this.homed) throw new Error('Önce Home yap'); const p = machineXY(this.session?.status); if (!p) throw new Error('Makine konumu okunamadı'); return [p[0], p[1]]; }

  // ---- sacın açısı ----
  #aciOku(anahtar) { this.#aciAnahtar = anahtar; this.#aci = null; try { const a = JSON.parse(this.depo.getItem(anahtar)); if (Array.isArray(a?.p1) && a.p1.length === 2 && a.p1.every(Number.isFinite) && Number.isFinite(a.deg) && Math.abs(a.deg) <= 45 && typeof a.corner === 'string') this.#aci = a; } catch { /* yok */ } }
  #aciYaz(a) { this.#aci = a; if (a) this.depo.setItem(this.#aciAnahtar, JSON.stringify(a)); else this.depo.removeItem(this.#aciAnahtar); this.#haber('change'); }
  #aciAnahtar = null;
  // durum: yok | tamam | eski (sıfır ya da köşe değişti) | bilinmiyor (kart sıfırı bildirmedi)
  get aci() {
    const a = this.#aci, w = this.sifir; if (!a) return { durum: 'yok', deg: 0 }; if (!w) return { durum: 'bilinmiyor', deg: a.deg };
    return { durum: angleState(a, w).state === 'ok' && a.corner === this.#tabletKose ? 'tamam' : 'eski', deg: a.deg };
  }
  get derece() { const a = this.aci; return a.durum === 'tamam' ? a.deg : 0; }
  // Köşe işaretliyse torcun köşeye uzaklığı (mm), değilse null
  get kenarUzak() { const p = this.#koseP, q = this.bagli ? machineXY(this.session.status) : null; return p && q && p.kose === this.#tabletKose && cornerStillZero(p, this.sifir) ? Math.hypot(q[0] - p[0], q[1] - p[1]) : null; }
  koseIsaretle() {
    if (!this.#tabletKose) throw new Error('Sıfır köşesi seçilmemiş'); if (!this.homed) throw new Error('Önce Home yap'); const p = machineXY(this.session?.status); if (!p) throw new Error('Makine konumu okunamadı');
    this.sifirla('xy'); this.#koseP = Object.assign([...p], { kose: this.#tabletKose }); this.#aciYaz(null);
  }
  // → { deg, dikkat }: dikkat, 5 dereceden eğik (onay ister)
  kenarOlc() {
    if (!this.izin('zero')) throw new Error('Makine şu an bu komutu alamaz'); if (this.#koseP && this.#koseP.kose !== this.#tabletKose) throw new Error('Sıfır köşesi değişti, köşeyi yeniden işaretle'); const r = measureEdge({ corner: this.#tabletKose, p1: this.#koseP, p2: machineXY(this.session.status), wco: this.sifir });
    if (!r.ok) throw new Error(r.reason); return { deg: r.deg, dikkat: r.warn, p1: this.#koseP };
  }
  aciKabul({ deg, p1 }) { if (!this.izin('zero') || !p1 || p1 !== this.#koseP || p1.kose !== this.#tabletKose || !cornerStillZero(p1, this.sifir)) throw new Error('Bu arada sıfır değişti, köşeyi yeniden işaretle'); this.#aciYaz({ p1: [...p1], deg, corner: this.#tabletKose }); }
  aciSil() { if (this.mesgul || this.basliyor) throw new Error('Kesim sürerken açı değişmez'); this.#aciYaz(null); }
  // Geçerli açıyla döndürülmüş iş (son birkaçı saklanır: ekran sık sorar)
  dondur(text, derece = this.derece) {
    const e = this.#isler.get(text); if (e?.derece === derece) return e; const y = dondurIs(text, derece); this.#isler.delete(text); this.#isler.set(text, y); if (this.#isler.size > 3) this.#isler.delete(this.#isler.keys().next().value); return y;
  }

  // ---- makrolar ----
  async #otur() { const s = this.session; for (let i = 0; i < 30 && s.live && !s.settled(); i++) await bekle(50); }
  #makroKes(s, neden, sifirlandi = false) { this.#hat = neden; const k = this.#makro; if (k && !sifirlandi) { if (k.torc) this.#torcSuphe = true; else this.#kip = true; } s.macroRunner.cancel(); }
  #kipYaz() { if (this.session.sendLine(KIP)) this.#kip = false; }
  async makro(m) {
    const h = makroDenetle(m); if (h) throw new Error(h); if (!this.izin('macro')) throw new Error('Makine şu an bu komutu alamaz');
    const s = this.session, d = this.#durSayi, k = (this.#makro = { torc: torcAcar(m.gcode) }), l = satirlar(m.gcode), ayni = () => this.session === s && this.#durSayi === d; this.#hat = null; this.#haber('change');
    try {
      await this.#otur(); if (this.session !== s) return; if (this.#durSayi !== d) throw new Error('DUR\'a basıldı, makro başlamadı'); if (this.mesgul || this.durBekliyor || !s.allowed.macro) throw new Error('Makine şu an bu komutu alamaz');
      if (l.some((q) => /^\$H[A-Z]/i.test(q.replace(/\s+/g, '')))) this.#eksenHome = true;
      const r = await s.macroRunner.run(l), hat = this.#hat; this.#hat = null; if (!ayni()) return;
      if (r.ok) { // 'ok' satırın alındığını söyler, hareketin bittiğini değil
        while (ayni() && s.connected && !s.settled() && !(s.live && ['Alarm', 'Sleep'].includes(s.status.state))) await bekle(30);
        if (!ayni()) return; if (s.connected) { if (this.durum === 'Alarm') throw new Error('Makro alarmla durdu'); if (kipBozuk(m.gcode)) { this.#kip = true; this.#kipYaz(); } return; }
      }
      if (!s.connected) { if (k.torc) this.#torcSuphe = true; else this.#kip = true; throw new Error('Bağlantı koptu, makro yarım kaldı'); }
      if (hat) throw new Error(hat + ', makro yarım kaldı');
      if (k.torc) s.softReset(); else { this.#kip = true; this.#kipYaz(); } // yarım kalan makro torcu açık ya da göreli kipi bırakmasın
      throw new Error(`Makro durdu: ${r.error}${r.line ? ' (' + r.line + ')' : ''}`);
    } finally { if (this.#makro === k) { this.#makro = null; this.#haber('change'); } }
  }

  // ---- makinedeki dosyalar ---- Aslına yazılmaz: kesimde kopyası gider
  async #okurken(f) {
    if (!this.izin('macro')) throw new Error(this.bagli ? 'Makine boştayken okunur' : 'Makine bağlı değil'); const s = this.session; this.okuyor = true; this.#haber('change');
    try { await this.#otur(); if (this.session !== s) throw new Error('Bağlantı kesildi'); return await f(s); } finally { if (this.session === s) { this.okuyor = false; this.#haber('change'); } }
  }
  dosyaListe() { return this.#okurken((s) => listSdFiles(s, { idleMs: 20000 })); } // gerçek kartta liste 6 sn sürüyor
  dosyaOku({ name, size }) { return this.#okurken((s) => readSdFile(s, name, size)); }

  // ---- alarm ----
  get alarm() {
    const s = this.session; if (!this.bagli || this.durum !== 'Alarm') return null; const i = alarmInfo(s.alarmCode);
    return { baslik: alarmLine(i.code), neden: i.why, cozum: i.fix, basili: i.pins ? pressedPins(s.status.pins) : '', sifirla: (i.reset || i.code == null) && !this.sifirlandi };
  }
  // Bazı alarmlarda kart sıfırlanmadan Home ve kilit açma işe yaramaz
  alarmSifirla() { if (this.mesgul || this.durum !== 'Alarm') throw new Error('Makine alarmda değil'); this.session.softReset(); this.sifirlandi = true; this.#haber('change'); }
  // Her durumda gönderir. → true: hat canlı görünüyordu. Durdu demek için kartın durduğunu bildirmesi beklenir (#dogrula)
  dur() {
    const s = this.session; if (!s) return false; this.#durSayi++; const canli = s.live, st = s.status, mk = this.#makro;
    s.macroRunner.cancel(); s.contJogger.stop(); s.stepJogger.reset();
    if (s.connected) { this.#durYolla(st); if (mk?.torc) s.softReset(); } if (mk && !mk.torc) this.#kip = true; if (mk?.torc && !canli) this.#torcSuphe = true; this.#dogrula(!canli, true); // makrodaki bekleme (G4) bitmeden M3 S0 işlenmez: kart sıfırlanır
    this.#haber('change'); return canli;
  }
  #durYolla(st) {
    const s = this.session; if (st?.state !== 'Run' && (this.runner.state === 'running' || st?.sd != null)) s.conn?.sendRealtime(0x21); // delme beklemesinde kart Idle der, iş sürer
    this.runner.stop()?.catch?.(() => {}); if (st?.state === 'Home') s.softReset(); // jog iptali home'u durdurmaz
  }
  // Durana kadar izler: kart basıştan SONRAKİ raporunda iş yok ve duruyor demeli. Demiyorsa yeniden gönderir; hat kopuksa gelince gönderir
  async #dogrula(koptu, haber) {
    this.durBekliyor = true; this.#durZaman = Date.now(); if (this.#durYolda) return; this.#durYolda = true; const s = this.session; let son = Date.now();
    try {
      for (;;) {
        await bekle(30); if (this.session !== s) return;
        if (!s.live) { koptu = true; continue; }
        if (koptu) {
          koptu = false; const st = s.status, is = st.sd != null || ['Run', 'Hold'].includes(st.state); if (is) s.conn.sendRealtime(0x21);
          for (let i = 0; i < 12 && is && this.runner.interruption?.reason === 'usb' && !this.mesgul; i++) await bekle(50); // yürütücü işe bağlansın ki kesinti 'DUR' diye yazılsın
          if (this.session !== s) return; if (is || ['Jog', 'Home'].includes(st.state)) { this.#durYolla(s.status); this.#mesaj('Bağlantı geldi, DUR gönderildi', true); } son = Date.now(); continue;
        }
        const st = s.status, is = st.sd != null; if (Date.now() - s.conn.statusAge() < son + 60 || this.mesgul) continue; // eski rapor ya da yürütücü durduruyor
        if (st.state === 'Alarm' || st.state === 'Sleep' || (st.state === 'Idle' && !is)) { if (this.#kip && st.state === 'Idle') this.#kipYaz(); this.durBekliyor = false; if (haber) this.#mesaj('Makine durdu'); this.#haber('change'); return; }
        if (Date.now() - son < 250) continue; son = Date.now();
        s.conn.sendRealtime(st.state === 'Home' || st.state === 'Idle' || (st.state === 'Hold' && String(st.subState) === '0') ? 0x18 : st.state === 'Jog' ? 0x85 : 0x21); // duran işi 0x18 bitirir, torç söner
      }
    } finally { this.#durYolda = false; }
  }
  // DUR gitti ama kart durduğunu bildirmedi
  get durGecikti() { return this.durBekliyor && !['uploading', 'starting'].includes(this.runner?.state) && Date.now() - this.#durZaman > 2500; }
  // Bağlantı yok ve kart hâlâ kesiyor olabilir
  get kopuk() { return !!this.session && !this.bagli && (this.mesgul || this.runner.interruption?.reason === 'usb' || this.durBekliyor || this.#torcSuphe || !!this.#makro?.torc); }

  // ---- kesim ----
  // yeni: baştan kesim (devamda açı kayıttaki dosyanın içindedir)
  kontroller(P, yeni = false) {
    const s = this.session, st = s?.status;
    const l = precheck({ status: { connected: !!s?.connected, live: !!s?.live, state: st?.state ?? null, wcoKnown: !!st?.wcoKnown }, homed: this.homed, axesCheck: boundsCheckFor(P, this.eksen, st), battery: null, recognized: null }).filter((q) => q.id !== 'battery');
    if (s?.noConfig) l.push({ id: 'ayarsiz', ok: false, text: 'Kart ayarsız açılmış: kapatıp aç' });
    if (yeni && this.aci.durum === 'eski') l.push({ id: 'aci', ok: false, text: ACI_ESKI });
    if (P?.lines.some((q) => q.words.some((w) => w.letter === 'G' && w.value > 54 && w.value < 60))) l.push({ id: 'g55', ok: false, text: 'Dosya başka bir iş sıfırı (G55–G59) kullanıyor: yeri denetlenemez, kesilmez' });
    return l;
  }
  // Karta yorum gitmez: gerçek kart bir kez yorum satırını komut sanıp kesimi durdurdu (tabletle aynı önlem)
  async basla({ text, ad, kuru = false, meta = {} }) {
    const aci = this.derece, d = this.dondur(text, aci).text, t = cardText(kuru ? dryRunText(d) : d), P = interpret(t), bak = () => { this.#kontrol(P, true); if (this.derece !== aci) throw new Error('Sac açısı değişti, yeniden bak'); }; bak();
    return this.#baslat(async (son) => { await son(); bak(); this.ilerleme = 0; await this.runner.start({ fileName: ad, text: t, program: P, meta: { ...meta, aci, edits: meta.edits ?? {}, ...(kuru ? { dryRun: true } : {}) } }); });
  }
  // Başlatma: onaydan yüklemeye kadar başka komut kapalı. Bu arada DUR'a basılırsa ya da sıfır değişirse başlamaz
  async #baslat(is) {
    if (this.basliyor) throw new Error('Zaten başlatılıyor'); const s = this.session, d = this.#durSayi, w = this.sifir?.join(); this.basliyor = true; this.#haber('change');
    try {
      await is(async () => {
        if (this.#kip && this.bagli) this.#kipYaz();
        for (let i = 0; i < 30 && this.bagli && !this.mesgul && !s.settled(); i++) await bekle(50); // son komutun cevabı ve ardından durum raporu
        if (this.session !== s) throw new Error('Bağlantı kesildi'); if (this.#durSayi !== d) throw new Error('DUR\'a basıldı, başlatılmadı'); if (this.sifir?.join() !== w) throw new Error('İş sıfırı değişti, yeniden bak');
        s?.conn?.sendRealtime(0x90); // önceki işin anlık hızı taşınmasın: her iş %100 başlar
      });
    } finally { this.basliyor = false; this.#haber('change'); }
  }
  #kontrol(P, yeni) { if (!this.session) throw new Error('Makine bağlı değil'); if (this.mesgul) throw new Error('Kesim sürüyor'); if (this.okuyor) throw new Error('Karttan dosya okunuyor'); if (this.#makro) throw new Error('Makro sürüyor'); if (this.durBekliyor) throw new Error('DUR sonrası makinenin durması bekleniyor'); const k = this.kontroller(P, yeni).find((q) => !q.ok); if (k) throw new Error('Başlatılamadı: ' + ({ homed: 'önce Home yap', idle: 'makine hazır değil', conn: 'makine bağlı değil' }[k.id] ?? k.text)); }
  duraklat() { if (this.runner?.state !== 'running') return Promise.resolve(); return this.runner.pause().then(() => { this.#dogrula(!this.bagli, false); }); }
  hiz(d) { return !!this.runner?.feedOverride(d); }

  // ---- devam ----
  get yarim() {
    if (this.mesgul) return null; let id = null; try { id = JobLog.lastUnfinished(this.depo); } catch { /* yok */ } if (!id) return (this.#yarim = null);
    const k = this.runner?.logId === id ? this.runner.interruption : null, anahtar = id + JSON.stringify(k);
    if (this.#yarim?.anahtar !== anahtar) { const kayit = JobLog.load(id, this.depo); this.#yarim = { anahtar, b: kayit && yarimBilgi(kayit, k) }; this.#onay = null; }
    return this.#yarim.b ?? { okunamadi: true, kayit: { id } }; // kaydı bozuk
  }
  // Kesim başladığındaki sıfırdan kayma [dx, dy] (onaylanmadıysa) ya da null
  get sifirKaydi() { const b = this.yarim, w = this.sifir; if (!b?.kayit.meta || !w) return null; const c = wcoCheck(b.kayit.meta.wco, w, this.#onay); return c.confirm ? c.diff : null; }
  // Kesim başka bir sac açısıyla başlamıştı (onaylanmadıysa) → { eski, yeni } ya da null. Devam hep kayıttaki açıyla sürer
  get aciKaydi() {
    const b = this.yarim, a = this.aci; if (!b?.kayit.meta || a.durum === 'bilinmiyor') return null; const eski = b.kayit.meta.aci ?? 0; if (Math.abs(a.deg - eski) <= 0.01) return null;
    return this.#aciOnay === b.kayit.id + ':' + a.deg ? null : { eski, yeni: a.deg };
  }
  aciOnayla() { this.#aciOnay = this.yarim.kayit.id + ':' + this.aci.deg; this.#haber('change'); }
  sifirOnayla() { this.#onay = this.sifirKaydi; this.#haber('change'); }
  yarimBirak() { const b = this.yarim; if (!b) return; JobLog.markResumed(b.kayit.id, this.depo); this.kayit.isle(b.kayit.id, { birakildi: true }); if (this.runner?.logId === b.kayit.id) this.runner.dismiss(); this.#yarim = null; this.#haber('change'); }
  async devam(mod, kontur) {
    const b = this.yarim; if (!b || b.okunamadi) throw new Error('Devam edilecek kesim yok');
    const engel = b.engel(mod === 'point' ? b.dur.contour : kontur); if (engel) throw new Error(engel);
    return this.#baslat(async (son) => {
    const d = devamDosyasi(b, mod, kontur); this.#kontrol(d.program); if (this.sifirKaydi) throw new Error('İş sıfırı kesim başladığındaki yerde değil'); if (this.aciKaydi) throw new Error('Sac açısı kesim başladığındaki açı değil');
    // Program yeniden açılınca bağlanılan iş başka cihazın (tablet) aynı adlı işi olabilir: karttaki dosya kayıtla aynı olmalı
    if (this.runner.reattached && this.runner.logId === b.kayit.id && (await this.session.conn.downloadText(b.kayit.meta.runFile)) !== b.kayit.meta.text) throw new Error('Karttaki iş bu programın işi değil, buradan devam edilemez');
    const m = b.kayit.meta; await son();
    this.#kontrol(d.program); if (this.sifirKaydi) throw new Error('İş sıfırı kesim başladığındaki yerde değil'); if (this.aciKaydi) throw new Error('Sac açısı kesim başladığındaki açı değil'); this.ilerleme = 0;
    await this.runner.startResume({ text: d.text, program: d.program, meta: { ...m, text: undefined, startedAt: undefined, runFile: undefined, resumeOf: b.kayit.id, resumeMode: mod, contourBase: b.temel + d.kontur } });
    JobLog.markResumed(b.kayit.id, this.depo); this.#yarim = null; this.#haber('change');
    });
  }
}
