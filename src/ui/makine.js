// 4 Makine (içeride 3. adım): makine paneli. Bağlan, jog, sıfırla, başlat, izle, durdur, devam et. Mantık src/makine/makine.js'te.
import { JogKeyPress } from '../makine/tablet/jog/keypress.js';
import { remainingSec, fmtDuration, fmtDeg } from '../makine/tablet/job/precheck.js';
import { Makrolar, torcAcar, satirlar, m5leKapatir } from '../makine/makro.js';
import { JOG_XY, JOG_Z } from '../makine/makine.js';
import { KOSE_ADI } from '../ayar.js';
import { interpret } from '../makine/tablet/gcode/interp.js';
import { Iz } from '../makine/iz.js';
import { ilkKesim } from '../geo/kural.js';
import { kacis } from './panel.js';
import { kisa } from './tuval.js';
import { sayiOku } from './panel.js';
import { Feedback, webAudioTones } from '../makine/tablet/feedback.js';
import { Makineler, eslestir } from '../makine/makineler.js';
import { GDepo } from '../makine/gdepo.js';
import * as DA from '../makine/dosyaayar.js';
import { kafaOku } from '../kesimayar.js';
import { ayarKutu } from './dosyapanel.js';
import { olculen, halkaHatasi, artikBoyu } from '../artik.js';
import { defterKutu, kutuKutu, kutuMetni } from './kayitlar.js';

const DURUM = { Idle: ['Hazır', 'iyi'], Run: ['Çalışıyor', 'is'], Jog: ['Hareket ediyor', 'is'], Home: ['Home yapıyor', 'is'], Hold: ['Bekletiliyor', 'is'], Alarm: ['ALARM', 'kotu'], Door: ['Kapak açık', 'kotu'], Check: ['Deneme kipi', 'kotu'], Sleep: ['Uykuda', 'kotu'] };
const KONTROL = { homed: 'Home yap', idle: 'Makine hazır değil', conn: 'Makine bağlı değil' };
const OK = { u: 'M12 20V5M6 11l6-6 6 6', d: 'M12 4v15M6 13l6 6 6-6', l: 'M20 12H5M11 6l-6 6 6 6', r: 'M4 12h15M13 6l6 6-6 6' }, ok = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${OK[k]}"/></svg>`;
const TUS = { ArrowRight: ['X', 1], ArrowLeft: ['X', -1], ArrowUp: ['Y', 1], ArrowDown: ['Y', -1], PageUp: ['Z', 1], PageDown: ['Z', -1] };
const HIZ_XY = [3000, 1500, 750, 300], HIZ_Z = [600, 300, 150, 60];
// Z adımı: 1 mm'ye kadar onda bir, 10 mm'ye kadar bir, sonra onar onar
export const Z_ADIM = [...Array.from({ length: 9 }, (_, i) => (i + 1) / 10), ...Array.from({ length: 9 }, (_, i) => i + 1), ...Array.from({ length: 10 }, (_, i) => (i + 1) * 10)];
// Dosyanın sıfırı sacın hangi köşesinde (fl, fr, bl, br): etiketten, yoksa işin yerinden; köşede değilse null
export function dosyaKosesi(metin, B) {
  const m = /;\s*PLAZMA-SIFIR-KOSE\s*:\s*(fl|fr|bl|br|rl|rr)\b/i.exec(metin); if (m) { const k = m[1].toLowerCase(); return { rl: 'bl', rr: 'br' }[k] ?? k; }
  if (!B) return null; const x = B.min[0] >= -0.5 ? 'l' : B.max[0] <= 0.5 ? 'r' : null, y = B.min[1] >= -0.5 ? 'f' : B.max[1] <= 0.5 ? 'b' : null; return x && y ? y + x : null;
}
const boyut = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
const sayi = (v) => (Number.isFinite(v) ? v.toFixed(2) : '–');
const oku = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export class MakineEkrani {
  boy = 10; boyZ = 1; hizXY = JOG_XY; hizZ = JOG_Z; dosya = null; #dosyalar = null; #mkDuzen = false; klavye = false; #klavyeT = 0; #basilan = new Map(); #bulunan = null; #is = null; #raf = 0; #y = { id: null, sec: false, kontur: null, tamam: false }; #uyanik = false;
  constructor({ kok, dur, uyari, pencere, makine, belge, tuval, bildir, hz, uyanik, gdepo = new GDepo(), gcodeSec, surum = '' }) {
    Object.assign(this, { kok, durDugme: dur, uyari, pencere, m: makine, belge, tuval, bildir, hz, uyanikYap: uyanik }); Object.assign(this, { gdepo, gcodeSec }); this.makineler = new Makineler(localStorage); this.makrolar = new Makrolar(localStorage);
    this.ses = localStorage.getItem('ses') !== '0'; this.fb = new Feedback({ vibrate() {}, playTones: webAudioTones, getSettings: () => ({ sound: this.ses, vibration: false }) }); makine.kayit.basla(surum); makine.kose = () => (this.dosya ? this.dosya.kose : this.hz()?.sonuc?.sac?.nokta ? null : this.hz()?.ayar.kose ?? null);
    const hizOku = (k, l, d) => { const v = +localStorage.getItem(k); return l.includes(v) ? v : d; }; this.hizXY = hizOku('jogXY', HIZ_XY, JOG_XY); this.hizZ = hizOku('jogZ', HIZ_Z, JOG_Z); this.boyZ = hizOku('jogBoyZ', Z_ADIM, 1);
    kok.innerHTML = '<div class="ust"><div id="mBag"></div><details id="mDAyar" open hidden><summary>Dosyanın kesim ayarları</summary><div id="mDA"></div></details><div id="mAyar"></div></div><div class="altlik" id="mIs"></div>';
    this.el = { bag: kok.querySelector('#mBag'), da: kok.querySelector('#mDA'), ayar: kok.querySelector('#mAyar'), is: kok.querySelector('#mIs') }; this.#jogKur();
    kok.addEventListener('click', (e) => { const b = e.target.closest('[data-is]'); if (b && !b.disabled) { this.fb.press(); this.#yap(b.dataset.is, b); } });
    kok.addEventListener('change', (e) => { const i = e.target; if (i.id === 'zBoy') this.#zBoy(+i.value); if (i.dataset.f) setTimeout(() => this.#dosyaDeger(i)); if (i.id === 'dRec' && i.value) this.#dosyaRecete(i.value); if (i.id === 'mSes') { this.ses = i.checked; localStorage.setItem('ses', this.ses ? '1' : '0'); this.fb.press(); } if (i.id === 'tAg') localStorage.setItem('taraAg', i.value.trim()); if (i.id === 'tKapi') localStorage.setItem('taraKapi', i.value.trim());
      const h = { jXY: 'hizXY', jZ: 'hizZ' }[e.target.id]; if (h) { this[h] = +e.target.value; localStorage.setItem(h === 'hizZ' ? 'jogZ' : 'jogXY', e.target.value); } if (e.target.id === 'yKontur') { this.#y.kontur = +e.target.value; this.#y.sec = true; this.guncelle(); this.tuval.ciz(); } });
    // DUR basar basmaz gider (tık beklenmez; klavye tıkı ayrı). Panel düğmesi basılıyken yenilenmez, yoksa tık kaybolur
    const D = '#dur, #sDur, [data-is=dur]'; addEventListener('pointerdown', (e) => { if (e.target.closest?.(D)) { this.dur(); if (e.target.closest('#sDur')) pencere.close(); } else if (kok.contains(e.target)) this.#basik = true; }, true);
    addEventListener('click', (e) => { const b = e.target.closest?.(D); if (!b) return; e.stopPropagation(); b.blur(); if (!e.detail) { this.dur(); if (b.id === 'sDur') pencere.close(); } }, true);
    const kalk = (e) => { if (e.type === 'blur' && e.target !== window) return; if (this.#basik) // düğmeler arası odak geçişi de blur yollar
      setTimeout(() => { this.#basik = false; this.guncelle(); }); }; for (const ad of ['pointerup', 'pointercancel', 'blur']) addEventListener(ad, kalk, true);
    this.m.addEventListener('mesaj', (e) => { if (e.detail.kotu) this.fb.error(); bildir(e.detail.metin, e.detail.kotu); });
    this.m.addEventListener('change', () => this.#iste()); this.m.addEventListener('ornek', () => this.#ornek()); this.m.addEventListener('bitti', (e) => { if (e.detail.sac) this.yer?.bitti(e.detail.sac); });
    this.guncelle(); setInterval(() => { if (this.m.mesgul || this.m.durBekliyor) this.#iste(); if (this.klavye && Date.now() - this.#klavyeT > 60000 && !this.#basilan.size) { this.klavye = false; this.#iste(); } }, 1000);
  }
  #basik = false;
  #iste() { if (!this.#raf) this.#raf = setTimeout(() => { this.#raf = 0; this.guncelle(); this.tuval.ciz(); }, 30); }
  // Sac açısıyla döndürülmüş iş
  is(s) { return this.m.dondur(s.gcode); }
  // Makinedeki dosya açıksa o, değilse çizimden hazırlanan G-code
  get hazir() { if (this.dosya) return this.dosya; const s = this.hz()?.sonuc; return s && !s.engel ? s : null; }

  // ---- DUR ----
  dur() {
    const vardi = !!this.m.session; if (vardi) this.fb.stop(); const canli = this.m.dur(); this.#birakHepsi();
    if (vardi && canli) this.bildir('DUR gönderiliyor…');
  }
  // Makine hareket ederken Esc ve boşluk da DUR'dur, yazı kutusunda ve pencere açıkken bile. true: tuş harcandı
  tus(e) {
    if ((e.key === 'Escape' || e.key === ' ') && this.m.hareketli) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.dur(); return true; }
    if (['Meta', 'Control', 'Alt'].includes(e.key)) { this.#birakHepsi(); return false; } // Cmd basılıyken Mac tuş bırakmayı bildirmez
    const y = TUS[e.key]; if (!y || !this.klavye || document.body.dataset.adim !== '3' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select')) return false;
    e.preventDefault(); e.stopImmediatePropagation(); this.#klavyeT = Date.now(); if (!e.repeat) this.#bas('t' + e.key, y, this.kok.querySelector(`[data-j="${y[0]}${y[1]}"]`)); return true;
  }
  tusBirak(e) { this.#birak('t' + e.key, true); }

  // ---- jog ----
  #jogKur() {
    const d = (e, y, i, ad) => `<button data-j="${e}${y}" aria-label="${ad}">${i}</button>`;
    this.el.ayar.innerHTML = `<div class="konum">${['X', 'Y', 'Z'].map((e) => `<div><small>${e}</small><b data-p="${e}">–</b></div>`).join('')}</div>
      <div id="mJog"><h3>Hareket <span class="acik">X ve Y adımı</span></h3><div class="cip">${[0.1, 1, 10, 100].map((b) => `<button data-is="boy" data-b="${b}">${kisa(b)} mm</button>`).join('')}</div>
      <div class="jog"><span></span>${d('Y', 1, ok('u'), 'Y artı')}<span></span><span></span>${d('Z', 1, 'Z' + '▲', 'Z yukarı')}${d('X', -1, ok('l'), 'X eksi')}<span></span>${d('X', 1, ok('r'), 'X artı')}<span></span><div class="zAdim" role="group" aria-label="Z adımı"><button data-is="zAz" aria-label="Z adımını küçült">−</button><select id="zBoy" aria-label="Z adımı, mm">${Z_ADIM.map((q) => `<option value="${q}"${q === this.boyZ ? ' selected' : ''}>${kisa(q)}</option>`).join('')}</select><button data-is="zCok" aria-label="Z adımını büyüt">+</button></div><span></span>${d('Y', -1, ok('d'), 'Y eksi')}<span></span><span></span>${d('Z', -1, 'Z' + '▼', 'Z aşağı')}</div>
      <p class="acik" id="mJogNot"></p>
      <div class="iki">${[['jXY', 'XY hızı', HIZ_XY, this.hizXY], ['jZ', 'Z hızı', HIZ_Z, this.hizZ]].map(([i, ad, l, v]) => `<label class="hizSec"><small>${ad}</small><select id="${i}" aria-label="${ad}, mm/dk">${l.map((q) => `<option value="${q}"${q === v ? ' selected' : ''}>${q}</option>`).join('')}</select></label>`).join('')}<button data-is="klavye" id="mKlavye">Klavyeyle</button></div>
      <h3>Sıfır</h3><div class="iki"><button data-is="home">Home</button><button data-is="kilit">Kilidi aç</button></div><div class="iki"><button data-is="sifirxy">Burayı X Y sıfırı yap</button><button data-is="sifirz">Z sıfırla</button></div>
      <div class="iki"><button data-is="sifirTabla" id="mTabla"></button></div><div class="iki"><button data-is="git">Sıfıra git</button><button data-is="cevre">Çevreyi dolaş</button></div>
      <details id="dSac"><summary>Sacın açısı<span id="mSacOz"></span></summary><div id="mSac"></div></details>
      <details><summary>Artık sac tanıt</summary><div id="mArtik"></div></details>
      <details><summary>Makrolar</summary><div id="mMakro"></div></details>
      <details><summary>G-code dosyaları</summary><div id="mDosya"></div></details>
      <details><summary>Kayıtlar ve ses</summary><div class="iki"><button data-is="defter">Kesim defteri</button><button data-is="karakutu">Kara kutu</button></div><label class="onay"><input type="checkbox" id="mSes"${this.ses ? ' checked' : ''}> Tuş ve uyarı sesleri</label></details></div>`;
    for (const k of ['sac', 'artik', 'makro', 'dosya']) this.el[k] = this.kok.querySelector('#m' + k[0].toUpperCase() + k.slice(1));
    for (const b of this.el.ayar.querySelectorAll('[data-j]')) {
      const y = [b.dataset.j[0], +b.dataset.j.slice(1)];
      b.addEventListener('pointerdown', (e) => { if (!e.button) this.#bas(e.pointerId, y, b); }); b.addEventListener('pointerleave', (e) => this.#birak(e.pointerId, false));
    }
    addEventListener('pointerup', (e) => this.#birak(e.pointerId, true), true); addEventListener('pointercancel', (e) => this.#birak(e.pointerId, false), true);
    const git = () => { this.#birakHepsi(); this.m.odakGitti(); }; addEventListener('blur', git); document.addEventListener('visibilitychange', () => { if (document.hidden) git(); });
  }
  // Aynı anda tek düğme: ikinci basış yok sayılır
  #bas(no, [e, y], b) {
    if (this.#basilan.size) return;
    this.fb.press(); const boy = e === 'Z' ? this.boyZ : this.boy, hiz = e === 'Z' ? this.hizZ : this.hizXY, k = new JogKeyPress({ canJog: () => this.m.izin('jog'), onTap: () => this.m.adim(e, y, boy, hiz), onHoldStart: () => this.m.surekli(e, y, hiz), onHoldEnd: () => this.m.birak() });
    if (k.down(no)) { this.m.basili = true; this.#basilan.set(no, { k, b }); b?.classList.add('basili'); }
  }
  #birak(no, tik) { const s = this.#basilan.get(no); if (!s) return; this.#basilan.delete(no); this.m.basili = false; s.b?.classList.remove('basili'); s.k.up(no, tik); }
  #birakHepsi() { for (const no of [...this.#basilan.keys()]) this.#birak(no, false); }

  #zBoy(v) { if (!Z_ADIM.includes(v)) return; this.boyZ = v; localStorage.setItem('jogBoyZ', String(v)); this.guncelle(); }

  // ---- sorular ---- Pencere açıkken de DUR'a basılabilir
  sor(baslik, icerik, evet, hayir = 'Vazgeç') {
    const d = this.pencere; if (d.open) return Promise.resolve(false);
    return new Promise((tamam) => {
      const bit = (v) => { d.onclose = null; d.classList.remove('serbest'); if (d.open) d.close(); tamam(v); };
      d.innerHTML = `<form method="dialog"><h2>${baslik}</h2>${icerik}<div class="alt">${this.m.session ? '<button type="button" class="dur" id="sDur">DUR</button>' : ''}<button type="button" id="vazgec">${hayir}</button><button type="button" class="ana" id="tamam">${evet}</button></div></form>`;
      d.querySelector('form').onsubmit = (e) => e.preventDefault(); d.classList.add('serbest'); d.show(); d.onclose = () => { if (!d.open) bit(false); }; d.onkeydown = (e) => { if (e.key === 'Escape') bit(false); };
      const el = (i) => d.querySelector('#' + i); el('vazgec').onclick = () => bit(false); el('tamam').onclick = () => bit(true); el('vazgec').focus();
    });
  }
  async #yap(is, b) {
    b.blur(); const m = this.m;
    try {
      if (is === 'boy') this.boy = +b.dataset.b;
      else if (is === 'zAz' || is === 'zCok') this.#zBoy(Z_ADIM[Z_ADIM.indexOf(this.boyZ) + (is === 'zCok' ? 1 : -1)]);
      else if (is === 'defter') this.#defter(); else if (is === 'karakutu') this.#karakutu();
      else if (is.startsWith('da')) this.#dosyaAyarIs(is, b);
      else if (is === 'mnSec' || is === 'mnDuzelt') await this.#makineIs(is, b.dataset.id);
      else if (is === 'klavye') { this.klavye = !this.klavye; this.#klavyeT = Date.now(); if (this.klavye) this.bildir('Ok tuşları X ve Y, Page Up ve Page Down Z. 1 dakika kullanılmazsa kapanır.'); }
      else if (is === 'baglan') await this.#baglan(this.kok.querySelector('#mAdres').value, b);
      else if (is === 'bagSec') this.#ac(this.#bulunan[+b.dataset.n]);
      else if (is === 'tara') await this.#tara(); else if (is === 'taraDur') this.#taraBirak();
      else if (is === 'kes') { if (!m.riskli) m.kes(); else if (await this.sor('Makine sürüyor olabilir. Ayrılınsın mı?', '<p>DUR karta <b>ulaşmamış</b> olabilir ve ayrılınca yeniden gönderilmez. Önce makineye bak, çalışıyorsa acil stopa bas.</p>', 'Yine de ayrıl')) m.kes(true); this.#is = null; }
      else if (is === 'home') { if (await this.sor('Home yapılsın mı?', '<p>Makine köşesine gidip konumunu bulacak. Yolunda engel olmasın.</p>', 'Home yap')) m.home(); }
      else if (is === 'kilit') { if (await this.sor('Kilit açılsın mı?', '<p>Alarm kapanır ama makine nerede olduğunu bilmez. Kesimden önce yine Home gerekir.</p>', 'Kilidi aç')) m.kilitAc(); }
      else if (is === 'sifirxy') { if (await this.sor('Burası X Y sıfırı olsun mu?', '<p>Torcun şu an durduğu yer işin sıfır köşesi olacak.</p>', 'Sıfır yap')) m.sifirla('xy'); }
      else if (is === 'sifirz') { if (await this.sor('Z sıfırlansın mı?', '<p>Kesimde sac her delmede yeniden ölçülür, çoğu zaman gerekmez.</p>', 'Z sıfırla')) m.sifirla('z'); }
      else if (is === 'git') { if (await this.sor('Sıfıra gidilsin mi?', '<p>Kafa önce en üste çıkar, sonra iş sıfırına gider. Torç açılmaz.</p>', 'Git')) await m.sifiraGit(); }
      else if (is === 'cevre') { const s = this.hazir; if (!s) throw new Error('Önce G-code hazırla'); if (await this.sor('Çevre dolaşılsın mı?', '<p>Kafa en üste çıkar ve işin çevresini gezer: sacın yettiğini gözünle görürsün. Torç açılmaz.</p>', 'Dolaş')) await m.cevreDolas(this.is(s)); }
      else if (is === 'alarmReset') m.alarmSifirla();
      else if (is === 'sifirTabla' || is.startsWith('sac')) await this.#sac(is);
      else if (is.startsWith('mk')) await this.#makro(is, b.dataset.id);
      else if (is.startsWith('ta')) await this.#tanitIs(is);
      else if (is.startsWith('ds')) await this.#dosyaIs(is, +b.dataset.n, b.dataset.key);
      else if (is === 'basla' || is === 'kuru') await this.#basla(is === 'kuru');
      else if (is === 'duraklat') await m.duraklat();
      else if (is === 'hiz') m.hiz(+b.dataset.d);
      else if (is[0] === 'y') await this.#devam(is);
    } catch (e) { this.bildir(e.message, true); }
    this.guncelle(); this.tuval.ciz();
  }

  // ---- bağlantı ----
  #taraBirak() { this.#taraNo++; this.#taraYol = null; }
  #ac(k) { this.#taraBirak(); localStorage.setItem('kart', JSON.stringify(k)); this.m.baglan(this.makineler.kaydet(k)); }
  async #baglan(a, b) { b.disabled = true; b.textContent = 'Bağlanıyor…'; try { this.#ac(await this.m.bul(a)); } finally { this.#cizilen.delete(this.el.bag); } }
  // Ağdaki makineler. 3. adıma bağlantısız girilince kendiliğinden başlar
  #taraNo = 0; #taraNot = ''; #taraT = 0; #taraYol = null;
  async #tara() {
    const no = ++this.#taraNo, port = Number(localStorage.getItem('taraKapi') || 80), agi = localStorage.getItem('taraAg') || '', bitti = () => no !== this.#taraNo || !!this.m.session; this.#bulunan = []; this.#taraTam = false; this.#taraNot = ''; this.#taraT = Date.now(); this.#taraYol = [0, 1]; this.#iste();
    try {
      if (!(Number.isInteger(port) && port > 0 && port < 65536)) throw new Error('Kapı 1 ile 65535 arasında bir sayı olmalı');
      await this.m.tara((k) => { this.#bulunan.push(k); this.#iste(); }, { agi, port, birak: bitti, ilerleme: (a, t) => { if (!bitti()) { this.#taraYol = [a, t]; this.#iste(); } } }); if (bitti()) return; this.#taraTam = true;
      const l = this.makineler.liste, { es } = eslestir(l, this.#bulunan); // adresi değişen makine adından tanınır
      for (const f of this.#bulunan) { const k = l.find((q) => q.id === es[f.ip]); if (k && (k.ip !== f.ip || k.port !== f.port || k.wsPort !== f.wsPort || (f.hostname && k.hostname !== f.hostname))) this.makineler.kaydet({ ...k, ip: f.ip, port: f.port, wsPort: f.wsPort, hostname: f.hostname ?? k.hostname }); }
      if (!this.#bulunan.length) this.#taraNot = 'Makine bulunamadı. Makine açık mı, bilgisayar aynı Wi-Fi\'de mi?' + (/Mac/.test(navigator.platform) ? ' Mac "yerel ağ" izni sorduysa izin ver.' : '');
    } catch (e) { if (!bitti()) this.#taraNot = e.message; } finally { if (no === this.#taraNo) this.#taraYol = null; this.#iste(); }
  }
  async #makineIs(is, id) {
    const k = this.makineler.liste.find((q) => q.id === id); if (!k) return; if (is === 'mnSec') { this.#ac(k); return; }
    let v = { ad: k.ad, adres: k.ip + (k.port !== 80 ? ':' + k.port : '') }, hata = '', sil = false;
    while (await this.sor('Makineyi düzelt', `<label>Ad<input id="mnAd" maxlength="40" style="width:100%" value="${kacis(v.ad)}"></label><label>Adres<input id="mnAdres" style="width:100%" value="${kacis(v.adres)}"></label><label class="onay"><input type="checkbox" id="mnSil"> Bu makineyi listeden sil</label>${hata ? `<p class="kotu">${kacis(hata)}</p>` : ''}`, 'Kaydet')) {
      const el = (i) => this.pencere.querySelector('#' + i); v = { ad: el('mnAd').value.trim(), adres: el('mnAdres').value.trim() }; sil = el('mnSil').checked; if (sil) { this.makineler.sil(id); return; }
      const m = /^([a-z0-9.-]+?)(?::(\d{1,5}))?$/i.exec(v.adres); if (!v.ad) hata = 'Ad boş olamaz'; else if (!m) hata = 'Adresi 192.168.1.50 gibi yaz'; else { this.makineler.kaydet({ ...k, ad: v.ad, ip: m[1], port: Number(m[2] ?? 80) }); return; }
    }
  }
  #baglanKutu() {
    const son = oku('kart'), l = this.makineler.liste, B = this.#bulunan ?? [], { es, belirsiz } = eslestir(l, B), acik = new Map(Object.entries(es).map(([ip, id]) => [id, ip])), yeni = B.map((q, i) => [q, i]).filter(([q]) => !es[q.ip]), T = this.#taraYol, ar = !!T;
    return '<h3>Makineye bağlan</h3>' + (l.length ? l.map((k) => { const ip = acik.get(k.id); return `<div class="mk"><button data-is="mnSec" data-id="${kacis(k.id)}"><span class="isik${ip ? ' acik_' : ''}"></span><span class="ad"><b>${kacis(k.ad)}</b><small>${kacis(ip ?? k.ip)}${ip ? ', açık' : this.#taraTam && !ar ? ', bulunamadı' : ''}</small></span></button><button data-is="mnDuzelt" data-id="${kacis(k.id)}" aria-label="${kacis(k.ad)}, düzelt">Düzelt</button></div>`; }).join('') : '')
      + (yeni.length ? `<h3>Ağda bulunan</h3>${yeni.map(([q, i]) => `<div class="mk"><button data-is="bagSec" data-n="${i}"><span class="isik acik_"></span><span class="ad"><b>${kacis(q.ad)}</b><small>${kacis(q.ip)}${belirsiz.includes(q.ip) ? ', aynı adlı birden çok makine var' : ''}</small></span></button></div>`).join('')}` : '')
      + (ar ? `<div class="cubuk" style="margin-top:8px" role="progressbar" aria-label="Ağ aranıyor"><i style="width:${Math.round((T[0] / T[1]) * 100)}%"></i></div><button data-is="taraDur" class="tam">Aranıyor… Durdur</button>` : `${this.#taraNot ? `<p class="acik">${kacis(this.#taraNot)}</p>` : ''}<button data-is="tara" class="tam">${this.#bulunan ? 'Yeniden ara' : 'Ağda makine ara'}</button>`)
      + `<div class="iki"><input id="mAdres" aria-label="Makine adresi" placeholder="192.168.1.50" style="min-width:0;flex:1.6" value="${kacis(son ? son.ip + (son.port !== 80 ? ':' + son.port : '') : '')}"><button data-is="baglan">Bağlan</button></div>
      <details id="dTara"${this.#taraAcik ? ' open' : ''}><summary>Arama ayarı</summary><p class="acik">Boş bırakırsan bilgisayarın bağlı olduğu ağ aranır.</p><label class="f">Ağ<input id="tAg" class="genis" placeholder="192.168.1" value="${kacis(localStorage.getItem('taraAg') ?? '')}"></label><label class="f">Kapı<input id="tKapi" inputmode="numeric" placeholder="80" value="${kacis(localStorage.getItem('taraKapi') ?? '')}"></label></details>`;
  }
  #taraAcik = false; #taraTam = false; #adimOnce = null;

  // ---- sacın yeri ve açısı ----
  get koseAdi() { return (KOSE_ADI[this.m.kose()] ?? '').toLowerCase(); }
  async #sac(is) {
    const m = this.m, ad = this.koseAdi;
    if (is === 'sifirTabla') { if (await this.sor(`Sıfır, tablanın ${ad} köşesi olsun mu?`, '<p>Makinenin o köşede gidebildiği son nokta işin sıfırı olur. Torç kımıldamaz. Sacı bu köşeye daya.</p>', 'Sıfır yap')) m.sifirTabla(); }
    else if (is === 'sacKose') { if (await this.sor(`Torç sacın ${ad} köşesinde mi?`, '<p>X Y sıfırı buraya alınır, önceki sac açısı silinir.</p>', 'Köşe burası')) { m.koseIsaretle(); this.bildir('Köşe işaretlendi. Torcu sacın kenarı boyunca X yönünde en az 300 mm götür.'); } }
    else if (is === 'sacKenar') { const o = m.kenarOlc(); if (!o.dikkat || await this.sor('Sac çok eğik görünüyor', `<p>Ölçülen açı <b>${fmtDeg(o.deg)}°</b>. Torç gerçekten sacın kenarında mı?</p>`, 'Yine de kullan')) { m.aciKabul(o); this.bildir(`Sac açısı ${fmtDeg(o.deg)}°. Kesim buna göre dönecek.`); } }
    else m.aciSil();
  }
  #sacKutu() {
    const m = this.m, a = m.aci, u = m.kenarUzak, k = (is, ad, ana, ac = m.izin('zero') && m.homed) => `<button class="${ana ? 'ana' : ''}" data-is="${is}"${ac ? '' : ' disabled'}>${ad}</button>`, sil = !m.mesgul && !m.basliyor;
    if (a.durum === 'tamam') return `<p>Sac <b>${fmtDeg(a.deg)}°</b> eğik. Kesim, kuru çalıştırma ve çevre buna göre döner. Sacı değiştirirsen yeniden ölç.</p><div class="iki">${k('sacSil', 'Açıyı sil', false, sil)}${k('sacKose', 'Yeniden ölç')}</div>`;
    if (a.durum === 'eski') return `<p class="kotu">Sıfır ya da köşe değişti, ölçülen açı (${fmtDeg(a.deg)}°) artık geçersiz.</p><div class="iki">${k('sacKose', 'Yeniden ölç')}${k('sacSil', 'Açısız devam', false, sil)}</div>`;
    if (a.durum === 'bilinmiyor') return '<p class="acik">Kayıtlı açı var, makinenin sıfırı bekleniyor.</p>';
    if (!m.kose()) return `<p class="acik">${this.dosya ? 'Bu dosyanın sıfırı sacın köşesinde değil' : 'Bu artığın köşeleri torçla gösterildi, yeri ve yönü biliniyor'}, açı ölçülmez.</p>`;
    if (u !== null) return `<p>Köşe tamam. Torcu sacın kenarı boyunca <b>X yönünde</b> götür: <b>${Math.floor(u / 10) * 10}</b> / 300 mm. Ne kadar uzaksa o kadar doğru ölçer.</p><div class="iki">${k('sacKenar', 'Kenar noktası', true, m.izin('zero') && u >= 300)}${k('sacKose', 'Köşeyi yenile')}</div>`;
    return `<p class="acik">Sac masada eğik duruyorsa ölç. Torcu sacın <b>${this.koseAdi}</b> köşesine götür.</p><div class="iki">${k('sacKose', 'Köşe burası')}</div>`;
  }

  // ---- artık tanıtma ---- Torç köşeden köşeye götürülür; ilk köşe iş sıfırı olur
  tanit = null;
  #tanitTamam() { const t = this.tanit, w = this.m.sifir; if (t && w && (Math.abs(w[0] - t[0][0]) > 0.02 || Math.abs(w[1] - t[0][1]) > 0.02)) { this.tanit = null; throw new Error('Bu arada iş sıfırı değişti: köşeleri baştan göster'); } }
  async #tanitIs(is) {
    const m = this.m; if (is === 'taSil') { this.tanit = this.tanit?.length > 1 ? this.tanit.slice(0, -1) : null; return; } if (is === 'taBirak') { this.tanit = null; return; }
    if (this.belge.kilit) throw new Error('Kesim sürüyor');
    if (is === 'taNokta') {
      if (!this.tanit) { if (!(await this.sor('Torç artığın köşesinde mi?', '<p>Burası ilk köşe ve <b>işin X Y sıfırı</b> olacak. Sonra torcu sacın çevresini dolaşarak sıradaki köşelere götür, her birinde "Köşe ekle"ye bas.</p>', 'İlk köşe burası'))) return; const p = m.torcYeri(); m.sifirla('xy'); this.tanit = [p]; return; }
      this.#tanitTamam(); const p = m.torcYeri(), s = this.tanit.at(-1); if (Math.hypot(p[0] - s[0], p[1] - s[1]) < 5) throw new Error('Torç son köşede duruyor, sıradaki köşeye götür'); this.tanit = [...this.tanit, p]; return;
    }
    this.#tanitTamam(); const A = olculen(this.tanit), h = halkaHatasi(A.halka); if (h) throw new Error(h); const [w, y] = artikBoyu(A), r = this.hz()?.recete, v = await this.yer.rafSor('Artığı rafa koy', `<p>${A.halka.length} köşe, <b>${kisa(w)} × ${kisa(y)} mm</b></p>`, { ad: `Artık ${kisa(w)} × ${kisa(y)}`, malzeme: localStorage.getItem('artikMalzeme') ?? '', kalinlik: r?.kalinlik ?? null }, 'Rafa koy'); if (!v) return;
    this.#tanitTamam(); const a = await this.yer.raf.ekle({ ...v, ...A }); this.tanit = null; this.yer.artikSec(a.id); this.bildir('Artık tanıtıldı ve sac olarak seçildi. 2 Yerleşim\'de "Yerleştir"e bas. Sacı ve sıfırı değiştirme.');
  }
  #artikKutu() {
    const m = this.m, ac = m.izin('zero') && m.homed, t = this.tanit, k = (is, ad, ana, acik = ac) => `<button class="${ana ? 'ana' : ''}" data-is="${is}"${acik ? '' : ' disabled'}>${ad}</button>`;
    if (!t) return `<p class="acik">Elindeki artık masadayken köşelerini torçla göster, şekli rafa geçsin ve parçalar içine yerleşsin.${m.session && !m.homed ? ' Önce Home gerekir.' : ''}</p><div class="iki">${k('taNokta', 'İlk köşe burası')}</div>`;
    return `<p><b>${t.length}</b> köşe gösterildi. Torcu çevreyi dolaşarak sıradaki köşeye götür.</p><div class="iki">${k('taNokta', 'Köşe ekle', t.length < 3)}${k('taSil', 'Sonuncuyu sil', false, true)}</div><div class="iki">${k('taBitir', 'Bitir', t.length > 2, ac && t.length > 2)}${k('taBirak', 'Vazgeç', false, true)}</div>`;
  }

  // ---- makrolar ----
  async #makro(is, id) {
    const M = this.makrolar, k = M.liste.find((q) => q.id === id);
    if (is === 'mkDuzen') this.#mkDuzen = !this.#mkDuzen; else if (is === 'mkHazir') M.hazirlariGetir();
    else if (is === 'mkSil') { if (await this.sor('Makro silinsin mi?', `<p><b>${kacis(k.name)}</b></p>`, 'Sil')) M.sil(id); }
    else if (is === 'mkYeni' || is === 'mkDuzelt') {
      let v = k ?? { name: '', gcode: '' }, hata = '';
      while (await this.sor(k ? 'Makroyu düzelt' : 'Yeni makro', `<label>Ad<input id="mkAd" maxlength="24" style="width:100%" value="${kacis(v.name)}"></label><label>Komutlar, her satıra bir tane<textarea id="mkKod" rows="7" spellcheck="false" style="width:100%">${kacis(v.gcode)}</textarea></label>${hata ? `<p class="kotu">${kacis(hata)}</p>` : ''}`, 'Kaydet')) {
        v = { id: k?.id, name: this.pencere.querySelector('#mkAd').value, gcode: this.pencere.querySelector('#mkKod').value };
        try { M.kaydet(v); break; } catch (e) { hata = e.message; }
      }
    } else if (is === 'mkCalis') {
      const t = torcAcar(k.gcode); if (await this.sor(`${kacis(k.name)} çalışsın mı?`, `<pre class="kod">${kacis(satirlar(k.gcode).join('\n'))}</pre>${t ? '<p class="kotu"><b>TORÇ YANAR.</b> Torcun altı boş, çevresi açık olsun.</p>' : ''}<p>Makinenin başında ol, kablolu acil stop elinin altında olsun.</p>`, t ? 'Torcu yak' : 'Çalıştır')) { await this.m.makro(k); this.bildir(k.name + ' bitti'); }
    }
  }
  #makroKutu() {
    const ac = this.m.izin('macro'), d = this.#mkDuzen, l = this.makrolar.liste;
    return `<div class="${d ? '' : 'makrolar'}">${l.map((k) => (d ? `<div class="iki"><span class="ad">${kacis(k.name)}</span><button data-is="mkDuzelt" data-id="${kacis(k.id)}">Düzelt</button><button data-is="mkSil" data-id="${kacis(k.id)}">Sil</button></div>` : `<button data-is="mkCalis" data-id="${kacis(k.id)}"${ac ? '' : ' disabled'}>${kacis(k.name)}${torcAcar(k.gcode) ? ' <span class="kotu">(yanar)</span>' : ''}</button>`)).join('')}</div><div class="iki"><button data-is="mkYeni">Yeni makro</button><button data-is="mkDuzen">${d ? 'Bitti' : 'Düzenle'}</button></div>${d && this.makrolar.eksik.length ? '<div class="iki"><button data-is="mkHazir">Silinen hazır makroları geri getir</button></div>' : ''}`;
  }

  // ---- G-code dosyaları ----
  async #dosyaIs(is, n, key) {
    const m = this.m; if (is === 'dsKapat') { this.#dosyaKapat(); return; }
    if (is === 'dsListe') { this.#dosyalar = await m.dosyaListe(); return; }
    if (is === 'dsPc') { const f = await this.gcodeSec?.(); if (f) this.dosyaAc(f); return; }
    if (is === 'dsSon') { const k = this.gdepo.al(key); if (k) this.dosyaAc({ ad: k.ad, metin: k.metin, kaynak: k.kaynak, edits: k.edits }); return; }
    const f = this.#dosyalar[n]; this.dosyaAc({ ad: f.name, metin: await m.dosyaOku(f), kaynak: 'kart' });
  }
  // kaynak: kart | bilgisayar | cizim. edits verilmezse bu dosyada en son kullanılan ayarlar gelir
  dosyaAc({ ad, metin, kaynak = 'bilgisayar', edits, amper = null }) {
    if (this.m.mesgul || this.m.basliyor) throw new Error('Kesim sürüyor'); const P = interpret(metin); if (!P.bounds) throw new Error(ad + ': içinde hareket yok, G-code değil');
    const k = this.gdepo.ekle({ ad, metin, kaynak, edits }); this.#dosyaKur({ ad, metin, kaynak, key: k.key, P, gruplar: DA.bul(metin, P).groups, amper }, k.edits); this.tuval.sigdir(this.dosyaKutusu); this.kok.querySelector('.ust').scrollTop = 0; this.guncelle(); this.tuval.ciz();
  }
  // Ayar değişince yeni nesne: onay penceresi açıkken değiştiyse kesim eskiyle başlamaz
  #dosyaKur(d, edits) {
    const kafa = kafaOku(this.hz()?.ayar), farkli = d.gruplar.headOffset.filter((g) => g.value !== kafa), E = d.edits ? edits : DA.kafayaUydur(d.metin, d.P, edits, kafa), u = DA.uygula(d.metin, d.P, E), t = u.text, P = u.changes.length ? interpret(t) : d.P, iz = new Iz(P, t), z = P.contours.map((k) => P.lines[ilkKesim(P, k)]?.to[2]).filter(Number.isFinite);
    this.dosya = { ...d, sd: true, edits: E, gcode: t, satir: u.changes.length, degisen: DA.degisenler(d.gruplar, E), kafaNot: kafa !== null && farkli.length && farkli.every((g) => DA.simdiki('headOffset', g.value, E) === kafa) ? `Dosyada kafa ofseti ${farkli.map((g) => kisa(g.value)).join(', ')} idi, bu makineninkine (${kisa(kafa)}) çevrildi.` : '', kayma: [0, 0], sayi: P.contours.length, kutu: P.bounds, sure: iz.sure, altZ: z.length ? Math.max(...z) + 1.5 : 5, hizlar: [...new Set(P.contours.map((k) => P.lines[ilkKesim(P, k)]?.feed).filter(Boolean))], kose: dosyaKosesi(d.metin, P.bounds), m5: m5leKapatir(t) };
    this.gdepo.ayar(d.key, E);
  }
  #dosyaDeger(i) {
    const d = this.dosya, [tur, asil] = i.dataset.f.split('|'), v = sayiOku(i.value), h = DA.degerHatasi(tur, v); if (!d || this.m.mesgul) return;
    i.classList.toggle('yanlis', !!h); if (h) { this.bildir(h, true); this.dosya = { ...d, yanlis: h }; this.guncelle(); return; }
    this.#cizilen.delete(this.el.da); this.#dosyaKur({ ...d, yanlis: null }, DA.ayarYaz(d.edits, tur, Number(asil), v)); this.guncelle(); this.tuval.ciz();
  }
  #dosyaRecete(id) { const d = this.dosya, r = this.hz()?.receteler.find((q) => q.id === id); if (!d || !r) return; this.#cizilen.delete(this.el.da); this.#dosyaKur({ ...d, yanlis: null, amper: r.amper || null }, DA.receteYaz(d.gruplar, d.edits, r)); this.bildir(`${r.ad} değerleri yazıldı. Kaynakta ${r.amper || '–'} A, ${r.hava || '–'} bar ayarla.`); this.guncelle(); this.tuval.ciz(); }
  #dosyaAyarIs(is, b) {
    const d = this.dosya; if (!d) return; this.#cizilen.delete(this.el.da); const D = { ...d, yanlis: null };
    if (is === 'daGeri') { const [tur, a] = b.dataset.f.split('|'); this.#dosyaKur(D, DA.ayarYaz(d.edits, tur, Number(a), Number(a))); } else if (is === 'daYuzde') this.#dosyaKur(D, DA.yuzdeYaz(d.edits, Math.min(200, Math.max(20, (d.edits.cutFeedPercent ?? 100) + Number(b.dataset.d))))); else if (is === 'daHepsi') this.#dosyaKur({ ...D, edits: undefined, amper: null }, {});
  }
  #dosyaKapat() { this.dosya = null; this.tuval.sigdir(); }

  // ---- kayıtlar ---- Pencere açıkken de DUR'a basılabilir
  #liste(baslik, ciz, dugme, is) {
    const d = this.pencere; if (d.open) return; const bit = () => { d.onclose = d.onclick = d.onchange = d.onkeydown = null; d.classList.remove('serbest', 'genis'); if (d.open) d.close(); };
    d.innerHTML = `<h2>${baslik}</h2><div class="kaydirma" id="lIc"></div><div class="alt">${this.m.session ? '<button type="button" class="dur" id="sDur">DUR</button>' : ''}${dugme}<button type="button" class="ana" id="tamam">Kapat</button></div>`; const yaz = () => { d.querySelector('#lIc').innerHTML = ciz(); }; yaz();
    d.classList.add('serbest', 'genis'); d.onkeydown = (e) => { if (e.key === 'Escape') bit(); }; d.onclose = () => { if (!d.open) bit(); }; d.onclick = (e) => { if (e.target.id === 'tamam') bit(); else is(e, bit, yaz); }; d.onchange = (e) => is(e, bit, yaz); d.show(); d.querySelector('#tamam').focus();
  }
  #defter() {
    const D = this.m.kayit.defter;
    this.#liste('Kesim defteri', () => defterKutu(D.list(), (k) => !!this.gdepo.al(k)), '', (e, bit) => {
      const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return;
      if (e.type === 'change' && e.target.dataset.d) { try { D.update(id, { [e.target.dataset.d]: e.target.value.trim() }); } catch (h) { this.bildir(h.message, true); } }
      else if (e.type === 'click' && e.target.closest('[data-tekrar]')) { const q = D.get(id), k = this.gdepo.al(q.key); bit(); if (!k) return; try { this.dosyaAc({ ad: k.ad, metin: k.metin, kaynak: k.kaynak, edits: q.edits, amper: Number(q.amps) || null }); } catch (h) { this.bildir(h.message, true); } }
    });
  }
  #karakutu() {
    const K = this.m.kayit.kutu;
    this.#liste('Kara kutu', () => kutuKutu(K.list()), '<button type="button" id="kkKopya">Kopyala</button>', (e) => { if (e.type === 'click' && e.target.id === 'kkKopya') navigator.clipboard.writeText(kutuMetni(K.list())).then(() => this.bildir('Kopyalandı'), (h) => this.bildir('Kopyalanamadı: ' + h.message, true)); });
  }
  get dosyaKutusu() { const b = this.dosya?.kutu; return b ? [Math.min(0, b.min[0]), Math.min(0, b.min[1]), Math.max(0, b.max[0]), Math.max(0, b.max[1])] : undefined; } // sıfırla birlikte
  #dosyaKutu() {
    const m = this.m, l = this.#dosyalar, d = this.dosya; if (m.okuyor) return '<p class="acik">Karttan okunuyor, birkaç saniye sürer…</p>';
    return `${l ? (l.length ? l.map((f, i) => `<button class="dosya${d?.kaynak === 'kart' && d.ad === f.name ? ' acikDugme' : ''}" data-is="dsAc" data-n="${i}"${m.izin('macro') ? '' : ' disabled'}><span>${kacis(f.name)}</span><small>${boyut(f.size)}</small></button>`).join('') : '<p class="acik">Kartta G-code dosyası yok.</p>') : ''}<div class="iki"><button data-is="dsListe"${m.izin('macro') ? '' : ' disabled'}>${l ? 'Karttakileri yenile' : 'Karttakileri listele'}</button><button data-is="dsPc">Bilgisayardan aç…</button></div>${this.gdepo.liste.length ? `<h3>Son dosyalar</h3>${this.gdepo.liste.slice(0, 8).map((k) => `<button class="dosya${d?.key === k.key ? ' acikDugme' : ''}" data-is="dsSon" data-key="${kacis(k.key)}"><span>${kacis(k.ad)}</span><small>${{ kart: 'karttan', cizim: 'çizimden' }[k.kaynak] ?? 'bilgisayardan'}</small></button>`).join('')}` : ''}`;
  }

  // ---- kesim ----
  async #basla(kuru) {
    const s = this.hazir; if (!s) throw new Error('Önce G-code hazırla'); if (this.tanit) throw new Error('Önce artık tanıtmayı bitir ya da vazgeç'); if (s.yanlis) throw new Error(s.yanlis); const m = this.m, sifir = m.sifir?.join(), der = m.derece, r = s.recete, ad = s.sd ? s.ad.split('/').pop().replace(/\.[^.]+$/, '') : (this.belge.yol?.split(/[\\/]/).pop().replace(/\.plazma$/i, '') || 'cizim') + (s.sac ? '-sac' + (s.sac.no + 1) : ''), aci = der ? [['Sac açısı', fmtDeg(der) + '°']] : [];
    const satir = s.sd ? [['Dosya', s.ad], ['Kesim hızı', s.hizlar.length ? s.hizlar.map(kisa).join(', ') + ' mm/dk' : '–'], ['Delme', String(s.sayi)], ...(s.degisen.length ? [['Değişen ayar', s.degisen.join(', ')]] : []), ...aci] : [['Sac', r.ad], ...(kuru ? [] : [['Kaynakta ayarlı olmalı', `${r.amper || '–'} A, ${r.hava || '–'} bar`]]), ['Kesim hızı', kisa(r.hiz) + ' mm/dk'], ['Yükseklik', `delme ${kisa(r.delmeZ)}, kesim ${kisa(r.kesimZ)} mm`], ['Parça / delme', `${s.parca} / ${s.kesimler.length}`], ...(s.sac ? [['Takılacak sac', `${s.sac.ad}${s.sac.adet > 1 ? `, ${s.sac.no + 1} / ${s.sac.adet}` : ''}`], ['Sıfır', s.sac.nokta ? 'artığın yeşil noktalı köşesi' : `sacın ${this.koseAdi} köşesi`]] : []), ...aci];
    const tamam = await this.sor(kuru ? 'Kuru çalıştırılsın mı?' : 'Kesim başlasın mı?', `<table class="oz">${satir.map(([a, b]) => `<tr><td>${a}</td><td>${kacis(b)}</td></tr>`).join('')}</table>${s.sd && !kuru ? '<p>Dosyada amper ve hava yazmaz: kaynağı saca göre ayarla.</p>' : ''}${s.m5 && !kuru ? '<p class="kotu">Bu dosya torcu M5 ile kapatıyor. Bu makinede M5 bir kez torcu söndürmemişti. M3 S0 ile kapatan dosya kullan.</p>' : ''}${kuru ? '<p>Torç açılmaz. Kafa bütün yolu gezer, her delmede saca inip ölçer.</p>' : ''}${s.sac && this.yer.kesildi(s.sac) && !kuru ? '<p class="kotu"><b>Bu sac daha önce kesildi.</b> Yeniden kesmek için masada yeni sac olmalı.</p>' : ''}<p><b>Makinenin başında ol, kablolu acil stop elinin altında olsun.</b></p>`, kuru ? 'Kuru çalıştır' : 'Kesimi başlat');
    if (!tamam) return; if (this.hazir !== s || m.sifir?.join() !== sifir || m.derece !== der) throw new Error('Bu arada iş, sıfır ya da açı değişti, yeniden bak');
    this.#is = null; const k = s.sd ? s : this.gdepo.ekle({ ad, metin: s.gcode, kaynak: 'cizim', edits: {} });
    await m.basla({ text: s.gcode, ad, kuru, meta: { key: k.key, edits: s.sd ? s.edits : {}, degisen: s.sd ? s.degisen : [], amper: s.sd ? s.amper : r.amper || null, ozet: s.sd ? 'dosyadan' : `${r.ad}, ${kisa(r.hiz)} mm/dk`, kayma: s.kayma, altZ: s.sd ? s.altZ : r.kesimZ + 1.5, ...(s.sd ? { dosya: true } : {}), ...(s.sac ? { sac: s.sac } : {}) } });
  }
  #isAl() { // süren işin izi: kayıttaki metinden (program yeniden açılmış olabilir)
    const e = this.m.log.entry, id = this.m.runner?.logId; if (!this.m.mesgul || !e?.meta?.text) return this.#is;
    if (this.#is?.id !== id) { const M = e.meta; this.#is = { id, meta: M, iz: new Iz(interpret(M.text), M.text, M.kayma) }; for (const q of e.samples ?? []) this.#is.iz.ornek([q[2], q[3], q[4]], q[5], M.altZ ?? 5); }
    return this.#is;
  }
  #ornek() { const i = this.#isAl(), s = this.m.session?.status; if (i && s?.state === 'Run') i.iz.ornek(this.m.konum, s.sd, i.meta.altZ ?? 5); }
  async #devam(is) {
    const m = this.m, y = m.yarim, D = this.#y; if (!y) return;
    if (is === 'yBirak') { if (await this.sor('Yarım kesim bırakılsın mı?', '<p>Bu kesime sonradan kaldığı yerden devam edilemez.</p>', 'Bırak', 'Geri')) m.yarimBirak(); } else if (is === 'yTamam') D.tamam = true; else if (is === 'ySec') { D.sec = true; D.kontur = y.kontur ?? 0; } else if (is === 'ySifir') m.sifirOnayla(); else if (is === 'yAci') m.aciOnayla(); else if (is === 'yKalan') {
      const q = this.#kalanYeri(y); if (q && await this.yer.yarimKullan(y.kayit.meta.sac, q.n, q.yarim, q.secim)) { m.yarimBirak(); this.yer.yerlesime(); this.bildir('Yarım kalan sac seçildi, gri yerler kesilmiş. "Yerleştir"e bas. Sacı ve sıfırı oynatma; oynadıysa sıfırı ve açıyı yeniden al.'); }
    } else {
      const nokta = is === 'yNokta', k = D.sec ? D.kontur : y.kontur;
      const tamam = await this.sor('Kesim devam etsin mi?', `<p>${nokta ? 'Torç kaldığı noktada yeniden delip kesimi sürdürecek.' : `<b>${y.temel + k + 1}.</b> kontur baştan kesilecek, sonra sıradakiler.`} Çizimde sarı görünüyor.</p><p><b>Makinenin başında ol, kablolu acil stop elinin altında olsun.</b></p>`, 'Devam et');
      if (!tamam) return; this.#is = null; await m.devam(nokta ? 'point' : 'contour', k);
    }
  }

  // Yarım kalan sac kullanılırsa: kaç çizgi kesilmiş, sıradakine başlanmış mı. Saca yerleştirilmiş iş değilse ya da yer seçilmediyse null
  #kalanYeri(y) {
    const d = this.#y, s = y.kayit.meta.sac?.kesim; if (!this.#sacliMi(y)) return null; if (y.bitmis && d.kontur === null) return { n: s.sira.length, yarim: false, secim: false };
    const secim = y.belirsiz || d.sec || y.bitmis, k = secim ? d.kontur : y.kontur; return k === null ? null : { n: y.temel + k, yarim: secim || y.dur.kind !== 'between' || !y.dur.exact, secim };
  }
  #sacliMi(y) { const s = y.kayit.meta?.sac; return !!s?.kesim && !!s.halka && s.kesim.sira.length === y.temel + y.sayi; }

  // ---- görünüm ----
  #cizilen = new Map(); #aciOnce = null; #alarmOnce = false;
  #yaz(el, h) { if (this.#cizilen.get(el) === h || this.#basik) return; this.#cizilen.set(el, h); const a = el.contains(document.activeElement) ? document.activeElement : null, q = a?.id ? '#' + a.id : a?.dataset.f ? `input[data-f="${a.dataset.f}"]` : null, v = a?.matches('input') && a.id ? a.value : null; el.innerHTML = h; if (q) { const i = el.querySelector(q); if (i) { if (v !== null) i.value = v; i.focus(); } } }
  guncelle() {
    const m = this.m, s = m.session, st = m.durum, mes = m.mesgul, k = m.konum, B = document.body;
    if (mes !== this.belge.kilit) { this.belge.kilit = mes; this.hz()?.goster(); } if (mes) B.dataset.mesgul = ''; else delete B.dataset.mesgul;
    if (mes !== this.#uyanik) { this.#uyanik = mes; this.uyanikYap(mes)?.catch?.(() => {}); }
    this.durDugme.hidden = !s; const uy = m.bagli && m.durGecikti ? 'Kart durduğunu BİLDİRMEDİ. Makineye bak, sürüyorsa acil stopa bas! DUR yeniden gönderiliyor.' : m.kopuk && m.durBekliyor ? 'DUR KARTA ULAŞMADI. Acil stopa bas! Bağlantı gelince DUR yeniden gönderilecek.' : m.kopuk ? 'Wi-Fi koptu, kesim sürüyor olabilir. DUR karta ulaşmaz: gerekirse acil stopa bas.' : s?.noConfig ? 'Kart ayarsız açılmış. Makineyi hareket ettirme, kartı kapatıp yeniden aç.' : ''; this.uyari.hidden = !uy; this.uyari.textContent = uy;
    if (!s) {
      const dt = this.kok.querySelector('#dTara'); if (dt) this.#taraAcik = dt.open;
      if (B.dataset.adim === '3' && this.#adimOnce !== '3' && Date.now() - this.#taraT > 60000) { this.#adimOnce = '3'; this.#tara(); }
      this.#yaz(this.el.bag, this.#baglanKutu());
    } else {
      const [ad, r] = m.bagli ? DURUM[st] ?? [st, ''] : [mes ? 'Bağlantı koptu' : 'Bağlanıyor…', 'kotu'];
      this.#yaz(this.el.bag, `<div class="durum"><b>${kacis(m.kart.ad)}</b><span class="rozet ${r}">${ad}</span>${mes ? '' : '<button data-is="kes">Ayrıl</button>'}</div>${m.alarm ? this.#alarmKutu(m.alarm) : ''}`);
    }
    this.#adimOnce = B.dataset.adim; const dd = this.dosya; this.kok.querySelector('#mDAyar').hidden = !dd || mes; if (dd) this.#yaz(this.el.da, ayarKutu(dd, this.hz()?.receteler ?? []));
    const zi = Z_ADIM.indexOf(this.boyZ); this.kok.querySelector('#zBoy').value = String(this.boyZ); this.kok.querySelector('[data-is=zAz]').disabled = zi === 0; this.kok.querySelector('[data-is=zCok]').disabled = zi === Z_ADIM.length - 1;
    this.kok.querySelector('#mJogNot').textContent = s ? 'Kısa bas: bir adım. Basılı tut: sürekli gider.' : 'Makineye bağlanınca açılır. G-code gerekmez.'; this.kok.querySelector('#mJog').hidden = mes;
    if (!s) this.#dosyalar = null; if (this.dosya && !mes && B.dataset.adim !== '3') this.#dosyaKapat();
    const al = !!m.alarm; if (al && !this.#alarmOnce) this.kok.querySelector('.ust').scrollTop = 0; this.#alarmOnce = al; // alarm kartı görünsün
    const aci = m.aci; this.kok.querySelector('#mTabla').textContent = `Sıfır: tablanın ${this.koseAdi} köşesi`.replace('  ', ' '); this.kok.querySelector('#mSacOz').textContent = aci.durum === 'tamam' ? `: ${fmtDeg(aci.deg)}°` : aci.durum === 'eski' ? ': geçersiz' : ''; if (aci.durum === 'eski' && this.#aciOnce !== 'eski') this.kok.querySelector('#dSac').open = true; this.#aciOnce = aci.durum;
    this.#yaz(this.el.sac, this.#sacKutu()); this.#yaz(this.el.artik, this.#artikKutu()); this.#yaz(this.el.makro, this.#makroKutu()); this.#yaz(this.el.dosya, this.#dosyaKutu());
    ['X', 'Y', 'Z'].forEach((e, i) => { this.kok.querySelector(`[data-p="${e}"]`).textContent = sayi(k?.[i]); });
    const kapa = (q, v) => this.kok.querySelectorAll(q).forEach((b) => { b.disabled = v; }), hepsi = m.homed && m.eksen && m.izin('macro');
    kapa('[data-j]', !m.izin('jog')); kapa('#mKlavye', !s); if (!s) this.klavye = false; kapa('[data-is=home]', !m.izin('home')); kapa('[data-is=kilit]', !m.izin('unlock')); kapa('[data-is^=sifir]', !m.izin('zero')); kapa('#mTabla', !m.izin('zero') || !m.eksen || !m.kose()); kapa('[data-is=git]', !hepsi); kapa('[data-is=cevre]', !hepsi || !this.hazir || aci.durum === 'eski');
    this.kok.querySelectorAll('[data-is=boy]').forEach((b) => b.classList.toggle('acikDugme', +b.dataset.b === this.boy)); this.kok.querySelector('#mKlavye').classList.toggle('acikDugme', this.klavye);
    this.#yaz(this.el.is, !s && !m.yarim ? this.#hazirKutu() : mes ? this.#surenKutu() : m.makroda ? '<p><b>Makro çalışıyor…</b></p><button class="dur" data-is="dur">DUR</button>' : m.basliyor ? '<p><b>Başlatılıyor…</b> Kart kontrol ediliyor.</p><button class="dur" data-is="dur">DUR</button>' : m.yarim ? this.#yarimKutu(m.yarim) : this.#hazirKutu());
  }
  #alarmKutu(a) { return `<div class="kutu alarm"><h3>${kacis(a.baslik)}</h3><p>${kacis(a.neden)}</p>${a.basili ? `<p>Şu an basılı görünen: <b>${kacis(a.basili)}</b></p>` : ''}<p><b>${kacis(a.cozum)}</b></p>${a.sifirla ? '<button class="ana" data-is="alarmReset">Kartı sıfırla</button>' : '<div class="iki"><button class="ana" data-is="home">Home</button><button data-is="kilit">Kilidi aç</button></div>'}</div>`; }
  #kontrolListe(l, hepsi) { return `<ul class="liste">${l.filter((q) => hepsi || !q.ok).map((q) => `<li class="${q.ok ? '' : 'kotu'}">${kacis(!q.ok && KONTROL[q.id] ? KONTROL[q.id] : q.text)}</li>`).join('')}</ul>`; }
  #hazirKutu() {
    const s = this.hazir; if (!s) return '<p class="acik">Kesim için G-code yok: <b>3 Kesim</b> adımında hazırla ya da yukarıdaki <b>G-code dosyaları</b>ndan aç. Hareket, Home ve sıfırlama G-code olmadan da çalışır.</p>'; if (!this.m.session && !s.sd) return '<p class="acik">G-code hazır. Kesmek için makineye bağlan.</p>';
    let l, hata = null; try { l = this.m.kontroller(this.is(s).program, true); } catch (e) { l = []; hata = e.message; } const ok = !hata && l.every((q) => q.ok), z = s.sd ? (s.sure.total ?? null) : null;
    const bas = s.sd ? `<div class="kutu sd"><h3>${kacis(s.ad)}</h3><p>${s.sayi} kesim${s.kutu ? `, ${kisa(s.kutu.max[0] - s.kutu.min[0])} × ${kisa(s.kutu.max[1] - s.kutu.min[1])} mm` : ''}${z ? `, yaklaşık ${fmtDuration(z)}` : ''}<br>${s.kose ? `Sıfır: sacın <b>${this.koseAdi}</b> köşesi` : 'Sıfırı sacın köşesinde değil: torcu dosyadaki sıfıra kendin götür'}</p>${s.m5 ? '<p class="kotu">Torcu M5 ile kapatıyor.</p>' : ''}${s.sayi ? '' : '<p class="kotu">Dosyada torcu açan satır yok.</p>'}<button data-is="dsKapat">Dosyayı kapat, çizime dön</button></div>` : '';
    if (!this.m.session) return bas + '<p class="acik">Kesmek için makineye bağlan.</p>'; if (hata || s.yanlis) return bas + `<p class="kotu">${kacis(hata ?? s.yanlis)}</p>`;
    if (this.tanit) return bas + '<p>Artık sacın köşeleri gösteriliyor. İş sıfırı değişti: kesim, tanıtma bitince ya da vazgeçince açılır.</p>';
    return bas + this.#kontrolListe(l, true) + `<button class="${ok ? 'ana' : ''}" data-is="basla"${ok ? '' : ' disabled'}>Kesimi başlat</button><button data-is="kuru"${ok ? '' : ' disabled'}>Kuru çalıştır (torç kapalı)</button>`;
  }
  #surenKutu() {
    const m = this.m, r = m.runner, i = this.#isAl(), st = m.session.status, sd = Number.isFinite(st?.sd) ? st.sd : null, ov = st?.ov?.[0] ?? 100, bas = i?.meta.startedAt, gecen = bas ? (Date.now() - new Date(bas).getTime()) / 1000 : null, kalan = i && sd !== null ? remainingSec(i.iz.sure, sd, gecen ?? 0) : null;
    if (r.state === 'uploading' || r.state === 'starting') { const y = Math.round((m.ilerleme ?? 0) * 100); return `<p><b>${r.state === 'uploading' ? 'Karta yükleniyor' : 'Başlatılıyor'}</b></p><div class="cubuk"><i style="width:${y}%"></i></div><button class="dur" data-is="dur">DUR</button>`; }
    const kosuyor = r.state === 'running' && m.bagli;
    return `<p><b>${r.state === 'pausing' ? 'Durduruluyor…' : m.kuru ? 'Kuru çalışıyor (torç kapalı)' : 'Kesiyor'}</b> · ${kacis(i?.meta.fileName ?? '')}</p><div class="cubuk"><i style="width:${sd ?? 0}%"></i></div><p>%${Math.round(sd ?? 0)}${i?.iz.yollar.length ? ` · kontur <b>${(i.meta.contourBase ?? 0) + Math.max(1, i.iz.kontur + 1)}</b> / ${(i.meta.contourBase ?? 0) + i.iz.yollar.length}` : ''}${kalan !== null ? ` · kalan yaklaşık <b>${fmtDuration(kalan)}</b>` : ''}</p>`
      + `<h3>Anlık hız</h3><div class="hiz"><button data-is="hiz" data-d="-10"${kosuyor ? '' : ' disabled'}>−10</button><b id="mOv">%${ov}</b><button data-is="hiz" data-d="10"${kosuyor ? '' : ' disabled'}>+10</button><button data-is="hiz" data-d="0"${kosuyor ? '' : ' disabled'}>%100</button></div>`
      + `<button data-is="duraklat"${kosuyor ? '' : ' disabled'}>${m.kuru ? 'Bitir' : 'Duraklat'}</button><button class="dur" data-is="dur" style="padding:14px">DUR</button>`;
  }
  #yarimKutu(y) {
    const m = this.m, D = this.#y, birak = '<button data-is="yBirak">Bu kesimi bırak</button>'; if (D.id !== y.kayit.id) this.#y = { id: y.kayit.id, sec: false, kontur: null, tamam: false };
    const d = this.#y, bas = (ic) => `<div class="kutu"><h3>Kesim yarım kaldı</h3>${ic}</div>`; if (y.okunamadi) return bas(`<p>Kaydı okunamadı, buradan devam edilemez.</p>${birak}`);
    const neden = `<p>${kacis(y.nedenMetni)}<br><span class="acik">${kacis(y.kayit.meta.fileName ?? '')}, ${y.temel + y.sayi} kontur</span></p>`; if (!m.bagli) return bas(neden + '<p>Devam etmek ya da kalan sacı kullanmak için makineye bağlan.</p>' + birak);
    if (y.bakilacak && !y.belirsiz && !d.tamam && !d.sec) return bas(neden + `<p>Son kayıt: <b>${y.temel + y.kontur + 1}. kontur${y.yuzde != null ? ', %' + y.yuzde : ''}</b> (çizimde sarı). Saca bak: kesik orada mı bitiyor?</p><button class="ana" data-is="yTamam">Evet, orada</button><button data-is="ySec">Hayır, konturu ben seçeyim</button>${birak}`);
    const sec = y.belirsiz || d.sec || y.bitmis, k = sec ? d.kontur : y.kontur, engel = k === null ? null : y.engel(k), noktaEngel = y.noktadan ? y.engel(y.dur.contour) : null, kay = m.sifirKaydi, l = m.kontroller(null).filter((q) => !q.ok), aci = m.aciKaydi, acik = !l.length && !kay && !aci;
    return bas(neden + (y.bitmis ? '<p>Bütün konturlar kesilmiş görünüyor. Öyleyse kesimi bırak.</p>' : sec ? '<p>Saca bak, <b>kesilmemiş ilk konturu</b> seç. Çizimde sarı görünür.</p>' : `<p>Kaldığı yer: <b>${y.temel + y.kontur + 1}. kontur${y.yuzde != null ? ', %' + y.yuzde : ''}</b></p>`)
      + (sec ? `<select id="yKontur" aria-label="Kontur" style="width:100%"><option value="" disabled${k === null ? ' selected' : ''}>Kontur seç…</option>${Array.from({ length: y.sayi }, (_, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${y.temel + i + 1}. kontur</option>`).join('')}</select>` : '')
      + (engel ? `<p class="kotu">${kacis(engel)}</p>` : '') + (kay ? `<p class="kotu">İş sıfırı kesim başladığındaki yerde değil: X ${kisa(kay[0])}, Y ${kisa(kay[1])} mm fark var.</p><button data-is="ySifir">Sıfır doğru, böyle devam</button>` : '') + (aci ? `<p class="kotu">Kesim ${fmtDeg(aci.eski)}° sac açısıyla başladı, şimdi ${fmtDeg(aci.yeni)}°. Kalanı <b>eski açıyla</b> kesilir: sac yerinden oynadıysa devam etme.</p><button data-is="yAci">Sac oynamadı, eski açıyla devam</button>` : '') + (l.length ? this.#kontrolListe(l) : '')
      + (!sec && y.noktadan ? `<button class="ana" data-is="yNokta"${acik && !noktaEngel ? '' : ' disabled'}>Kaldığı noktadan devam</button>` : '') + `<button class="${sec || !y.noktadan ? 'ana' : ''}" data-is="yKonturdan"${acik && k !== null && !engel ? '' : ' disabled'}>Konturun başından devam</button>` + (sec ? '' : '<button data-is="ySec">Başka kontur seç</button>') + (this.#sacliMi(y) ? `<button data-is="yKalan"${this.#kalanYeri(y) ? '' : ' disabled'} title="Kesilen yerler dolu sayılır, parçalar boş yerlere yeniden yerleştirilir">Yarım kalan sacı kullan</button>` : '') + birak);
  }
  // Boyamadan önce: çizim sac açısıyla dönük mü, makinedeki dosya yüzünden gizli mi
  gorunum(t) {
    const m = this.m; let don = null, gizli = false;
    if (document.body.dataset.adim === '3' || m.mesgul) { const M = m.mesgul ? this.#isAl()?.meta : m.yarim?.kayit.meta, s = this.hazir; gizli = M ? !!M.dosya : !!s?.sd; const d = M ? M.aci ?? 0 : s && !s.sd ? m.derece : 0, k = (M ?? s)?.kayma ?? [0, 0]; if (d) don = { derece: d, k: [-k[0] || 0, -k[1] || 0] }; }
    if (JSON.stringify(don) !== JSON.stringify(t.don)) t.don = don; t.gizli = gizli;
  }
  // Masa, sıfır, torç, kesilen bölüm. Çizim koordinatında: iş = çizim + kayma
  ciz(t) {
    const m = this.m, B = document.body.dataset.adim; if (B !== '3' && !m.mesgul) return;
    const y = !m.mesgul ? m.yarim : null, i = m.mesgul ? this.#isAl() : null, K = i?.meta.kayma ?? (y?.kayit.meta?.kayma) ?? this.hazir?.kayma ?? [0, 0], c = t.cx, D = ([a, b]) => [a - K[0], b - K[1]];
    const cizgi = (l, renk, kalin) => { c.strokeStyle = renk; c.lineWidth = kalin; c.lineCap = 'round'; c.beginPath(); for (const pts of l) pts.forEach((p, n) => { const q = t.ekran(p); if (n) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.stroke(); c.lineCap = 'butt'; };
    const w = m.sifir, E = m.eksen; this.masa = null;
    if (w && E?.x && E?.y) { const a = D([E.x.min - w[0], E.y.min - w[1]]), b = D([E.x.max - w[0], E.y.max - w[1]]); this.masa = [a[0], a[1], b[0], b[1]]; c.setLineDash([8, 5]); cizgi([[a, [b[0], a[1]], b, [a[0], b[1]], a]], '#5a6570', 1.5); c.setLineDash([]); }
    if (w) { const o = t.ekran(D([0, 0])); c.strokeStyle = '#1d9e55'; c.lineWidth = 2; c.beginPath(); c.moveTo(o[0], o[1] - 26); c.lineTo(o[0], o[1]); c.lineTo(o[0] + 26, o[1]); c.stroke(); c.fillStyle = '#14713c'; c.font = '600 11px system-ui'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText('sıfır', o[0] - 4, o[1] + 4); }
    if (w && (m.derece || m.kenarUzak !== null)) { const p = m.konum, a = (m.derece * Math.PI) / 180, yon = ['fr', 'br', 'rr'].includes(m.kose()) ? -600 : 600, b = m.derece ? [Math.cos(a) * yon, Math.sin(a) * yon] : p; if (b) { c.setLineDash([3, 5]); cizgi([[D([0, 0]), D(b)]], '#1d9e55', 2); c.setLineDash([]); } }
    if (this.tanit && !i) { const o = this.tanit[0], l = this.tanit.map((p) => D([p[0] - o[0], p[1] - o[1]])); cizgi([l.length > 2 ? [...l, l[0]] : l], '#6b4fb3', 2.5); l.forEach((p) => t.nokta(p, '#6b4fb3', 6)); }
    if (!i && !y && this.dosya) { const s = this.is(this.dosya); if (this.#dIz?.s !== s) this.#dIz = { s, iz: new Iz(s.program, s.text) }; cizgi(this.#dIz.iz.yollar, '#d9560b', 1.6); }
    if (t.gizli && i) cizgi(i.iz.yollar, '#d9560b', 1.6);
    if (i) { const k = i.iz.kesilen(); cizgi([...k.tam.map((n) => i.iz.yollar[n]), k.yarim], '#14713c', 4); }
    if (y?.P) { this.#yIz = this.#yIz?.b === y ? this.#yIz : { b: y, iz: new Iz(y.P, y.kayit.meta.text, K) }; const k = this.#y.sec || y.belirsiz || y.bitmis ? this.#y.kontur : y.kontur; if (t.gizli) cizgi(this.#yIz.iz.yollar, '#d9560b', 1.6); if (k !== null && this.#yIz.iz.yollar[k]) cizgi([this.#yIz.iz.yollar[k]], '#e0a800', 5); if (y.nokta && !y.belirsiz && !this.#y.sec) t.nokta(D(y.nokta), '#c62828', 6); }
    const p = m.konum; if (p) { const q = t.ekran(D(p)); c.strokeStyle = '#c41f1f'; c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 9, 0, 7); c.moveTo(q[0] - 15, q[1]); c.lineTo(q[0] + 15, q[1]); c.moveTo(q[0], q[1] - 15); c.lineTo(q[0], q[1] + 15); c.stroke(); }
  }
  #yIz = null; #dIz = null;
  // Program kapatılırken: true ise kapanabilir
  async kapanabilir() {
    const m = this.m; if (!m.session) return true;
    if (m.makroda && !m.mesgul && !m.kopuk) { if (!(await this.sor('Makro çalışıyor. Program kapatılsın mı?', '<p>Kart sıfırlanır: makro durur, torç söner.</p>', 'Durdur ve kapat', 'Açık kalsın'))) return false; m.kes(true); await new Promise((t) => setTimeout(t, 200)); return true; }
    if (!m.riskli) { const h = ['Jog', 'Home'].includes(m.durum); m.kes(); if (h) await new Promise((t) => setTimeout(t, 200)); return true; } // dur baytı hattan çıksın
    if (!(await this.sor(m.durBekliyor ? 'DUR doğrulanmadı. Program kapatılsın mı?' : 'Kesim sürüyor. Program kapatılsın mı?', m.durBekliyor ? '<p>Kart durduğunu bildirmedi ve kapanınca DUR <b>yeniden gönderilmez</b>. Makineye bak, sürüyorsa acil stopa bas.</p>' : '<p>Kart kesmeye <b>devam eder</b>, bu ekrandan durduramazsın. Programı yeniden açıp bağlanınca izlemeye devam edilir.</p>', 'Yine de kapat', 'Açık kalsın'))) return false;
    this.m.log.flush(); return true;
  }
}
