// Sağ panelin alt bölümü: sac seç, kesime hazırla, G-code kaydet; reçete ve makine ayarı pencereleri
import { hazirla } from '../hazirlik.js';
import { bosluklariKapat } from '../geo/analiz.js';
import { ALANLAR, dogrula, hazirReceteler } from '../recete.js';
import { KOSE_ADI, ayarDogrula, hazirAyar } from '../ayar.js';
import { kacis, sayiOku } from './panel.js';
import { kisa } from './tuval.js';
import { beklet } from './ertele.js';
import { AYAR_ALANLARI, temel, etkin, kalici, gecerli, alanAdi } from '../kesimayar.js';
import { SekilSekmesi } from './sekilsekme.js';

const sure = (s) => (s < 60 ? Math.max(1, Math.round(s)) + ' sn' : Math.floor(s / 60) + ' dk ' + String(Math.round(s % 60)).padStart(2, '0') + ' sn');

export class Hazirlik {
  sonuc = null; #no = 0; #ayarda = false; #digerAcik = false; #yanlis = null;
  yer = null; #yolu = null; #sacda = null;
  constructor({ kok, belge, tuval, pk, ayar, receteler, bildir, makineye }) {
    Object.assign(this, { kok, belge, tuval, pk, ayar, receteler, bildir, makineye });
    this.sekil = new SekilSekmesi(this);
    belge.addEventListener('belge-degisti', () => { if (!this.#ayarda) this.oto = false; this.#yanlis = null; this.gecersiz(); });
    belge.addEventListener('yerlesim-degisti', () => { this.oto = false; this.gecersiz(); }); belge.addEventListener('yerlesim-isaret', () => this.goster());
    kok.addEventListener('change', (e) => { const i = e.target.closest('[data-k]'); if (i) setTimeout(() => this.#degisti(i.dataset.k, i.value)); }); // odak yer değiştirdikten sonra
    kok.addEventListener('toggle', (e) => { this.#digerAcik = e.target.open; }, true);
    this.goster();
  }
  get etkin() { return this.recete ? etkin(this.recete, this.ayar, this.belge.kesim) : { recete: null, ayar: this.ayar, hata: null }; }
  // Kesim ayarı değişti: G-code hazırdıysa yeni değerle kendiliğinden yeniden hazırlanır
  #degisti(k, ham) {
    const f = AYAR_ALANLARI.find((a) => a.k === k), v = f.sec ? ham : sayiOku(ham), d = { ...this.belge.kesim }; if (!this.recete || this.belge.kilit) return;
    if (!f.sec && !Number.isFinite(v)) { this.#yanlis = { k, ham }; this.gecersiz(); return; }
    if (v === temel(this.recete, this.ayar)[k]) delete d[k]; else d[k] = v;
    this.#yanlis = null; this.#ayarla(d); this.goster();
  }
  #ayarla(d) { this.ayarIsi(() => this.belge.kesimAyarla(d)); }
  // Kesim ayarı değişikliği: çizim değişmedi, hazırdıysa kendiliğinden yeniden hazırlanır
  ayarIsi(f) { this.#ayarda = true; try { f(); } finally { this.#ayarda = false; } if (this.oto && !this.etkin.hata) this.calistir(); }
  get recete() { return this.receteler.find((r) => r.id === this.belge.receteId) ?? null; }
  // Çizim, reçete ya da ayar değişti: hazırlanan G-code artık bu çizimin değil
  gecersiz() { if (this.belge.kilit) return; this.#no++; this.sonuc = null; this.calisiyor = false; this.#yolu = null; this.goster(); this.tuval.ciz(); }
  // Tuvalde ne görünür: 1. adımda ve tek şekil ayarlanırken çizim, öbürlerinde (yerleşim varsa) sac. Takım yolu ait olduğu görüntüyle birlikte
  gorunus() {
    const A = Number(document.body.dataset.adim), y = this.yer, s = this.sonuc, T = this.tuval, yh = A === 4 ? y?.hata : null, sac = !!y?.goruntu && !yh && (A === 4 || (A > 1 && !this.sekil.acik && !s?.cizimde)), nest = !!y?.var_, ayni = nest ? sac && A !== 4 : true;
    T.sahne = sac ? y.sekiller() : null; T.yolu = ayni ? this.#yolu : null; T.hataOge = yh ? yh.konturlar : !s ? [] : s.engel ? (nest && !s.cizimde ? sac && A !== 4 : A !== 4 || !nest) ? s.konturlar : [] : ayni ? s.kesilmeyen : [];
    if (this.#sacda !== null && sac !== this.#sacda) T.sigdir(sac ? y.kutu : undefined); this.#sacda = sac;
  }
  get sacda() { return !!this.tuval.sahne; }
  async calistir() {
    if (this.belge.kilit) return;
    const e = this.etkin; if (this.#yanlis) { this.bildir('Kırmızı alana sayı yaz', true); return; }
    this.oto = true; this.gecersiz(); const no = this.#no; this.calisiyor = true; this.goster();
    let s; try { s = e.hata ? { engel: e.hata, konturlar: [] } : await this.#uret(e); } catch (h) { s = { engel: 'Beklenmeyen hata: ' + h.message, konturlar: [] }; }
    if (no !== this.#no) return; // bu arada bir şey değişti
    this.calisiyor = false; this.sonuc = s;
    if (!s.engel) { this.belge.sec([]); this.#yol(s); } // seçim mavisi delik mavisine karışmasın
    this.goster(); this.tuval.ciz();
  }
  async #uret(e) {
    const u = (i) => this.pk.uret(i); if (!this.yer?.var_) return hazirla(this.belge.sekiller, e.recete, e.ayar, u);
    if (!e.recete) return { engel: 'Önce sac seç', konturlar: [] }; const y = await this.yer.kesim(e.recete, e.ayar); if (y.engel) return y;
    const s = await hazirla(y.sekiller, e.recete, e.ayar, u, y.sac); return s.engel ? s : { ...s, uyarilar: [...y.not, ...s.uyarilar], sac: { ...y.bilgi, kesim: y.kayit(s.kesimler) }, kaynak: new Map(y.sekiller.map((q) => [q.id, q.kaynak])) };
  }
  #yol(s) {
    const y = { kerf: s.recete.kerf, delik: new Path2D(), dis: new Path2D(), giris: new Path2D(), noktalar: [] };
    const cek = (P, l) => l.forEach((p, i) => (i ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1])));
    for (const k of s.kesimler) { cek(k.delik ? y.delik : y.dis, k.yol); if (k.giris > 1) cek(y.giris, k.yol.slice(0, k.giris)); y.noktalar.push({ p: k.p, delik: k.delik, ozel: k.ozel }); }
    this.#yolu = y;
  }
  #alanlar() {
    const t = temel(this.recete, this.ayar), d = this.belge.kesim, grup = new Map(); let son = '';
    for (const f of AYAR_ALANLARI) {
      if (!gecerli(f.k, t, d)) continue;
      const v = d[f.k] ?? t[f.k], deg = f.k in d, ad = (x) => (f.sec ? f.sec.find(([s]) => s === x)[1] : kisa(x));
      const h = `<label class="ay${deg ? ' degisti' : ''}"><span>${alanAdi(f, t, d)}</span>` + (f.sec ? `<select data-k="${f.k}">${f.sec.map(([s, m]) => `<option value="${s}"${s === v ? ' selected' : ''}>${m}</option>`).join('')}</select>` : `<input data-k="${f.k}" inputmode="decimal" class="${this.#yanlis?.k === f.k ? 'yanlis' : ''}" value="${this.#yanlis?.k === f.k ? kacis(this.#yanlis.ham) : kisa(v)}"><i>${f.birim}</i>`)
        + (deg ? `<small>${f.yer === 'sac' ? 'reçetede' : 'ayarlarda'} ${ad(t[f.k])} · <button type="button" data-geri="${f.k}">geri al</button></small>` : '') + '</label>';
      grup.set(f.grup, (grup.get(f.grup) ?? '') + h);
    }
    for (const [g, h] of grup) son += g === 'Diğer' ? `<details${this.#digerAcik || AYAR_ALANLARI.some((f) => f.grup === g && f.k in d) ? ' open' : ''}><summary>Diğer ayarlar</summary>${h}</details>` : `<h3>${g}</h3>${h}`;
    return son + (Object.keys(d).length ? '<div class="iki"><button id="receteDon">Hepsini geri al</button><button id="receteYaz">Kalıcı yap…</button></div>' : '');
  }
  goster = () => {
    if (beklet(this.goster)) return;
    const s = this.sonuc, r = this.recete, e = this.etkin, ae = document.activeElement, odak = this.kok.contains(ae) ? (ae.id ? '#' + ae.id : ae.dataset.k ? `[data-k="${ae.dataset.k}"]` : ae.dataset.o ? `[data-o="${ae.dataset.o}"]` : null) : null, kay = this.kok.querySelector('.ust')?.scrollTop ?? 0;
    const tek = this.sekil.acik, yS = this.yer?.var_ ? this.belge.yerlesim : null; this.gorunus();
    this.kok.innerHTML = `<div class="sekme" role="tablist"><button role="tab" data-sekme="0" aria-selected="${!tek}">Bütün şekiller</button><button role="tab" data-sekme="1" aria-selected="${tek}">Tek şekil</button></div>` + (tek ? `<div class="ust">${this.sekil.html(r, e)}` : `<div class="ust"><h3>Sac</h3><select id="sac" aria-label="Sac"><option value="">Sac seç…</option>${this.receteler.map((q) => `<option value="${kacis(q.id)}"${q === r ? ' selected' : ''}>${kacis(q.ad)}</option>`).join('')}</select>`
      + (r ? `<p class="acik">Kaynakta elle ayarla: <b>${r.amper || '–'} A</b>, <b>${r.hava || '–'} bar</b>${r.not ? '<br>' + kacis(r.not) : ''}</p>` + this.sekil.silinenOzet() + this.sekil.ozet() + this.#alanlar() : '<p class="acik">Sacı seçince kesim ayarları gelir, hepsini buradan değiştirebilirsin.</p>'))
      + `</div><div class="altlik">` + (yS ? yS.sonuc.saclar.length > 1 ? `<div class="cip sacSec" role="group" aria-label="Kesilecek sac">${yS.sonuc.saclar.map((q, i) => `<button data-sacno="${i}" class="${i === yS.no ? 'acikDugme' : ''}" aria-pressed="${i === yS.no}">${i + 1}. sac${q.bitti ? ' ✓' : ''}</button>`).join('')}</div>` : `<p class="acik">${kacis(yS.sonuc.saclar[0].ad)}, yerleştirilmiş${yS.sonuc.saclar[0].bitti ? '. Bu sac kesildi.' : ''}</p>` : '') + (e.hata && !s?.engel ? `<p class="kotu" role="alert">${kacis(e.hata)}</p>` : this.#yanlis ? '<p class="kotu" role="alert">Kırmızı alana sayı yaz</p>' : '')
      + (s?.engel ? `<p class="kotu" role="alert">${kacis(s.engel)}</p>${s.acik ? '<button id="bosluk">1 mm\'ye kadar boşlukları kapat</button>' : ''}` : '')
      + (s && !s.engel ? `<p><b>${s.parca}</b> parça, <b>${s.kesimler.length}</b> delme<br>Kesim boyu <b>${(s.uzunluk / 1000).toFixed(2)} m</b>, yaklaşık <b>${sure(s.saniye)}</b> <span class="acik">(boşta gezme hariç)</span></p>`
        + '<p class="acik"><span class="k delik"></span>delik <span class="k dis"></span>dış kenar <span class="k giris"></span>giriş. Numaralar kesim sırası.</p>'
        + (s.tasinan ? `<p class="acik">${s.tasinan} giriş komşu parçaya değmesin diye hurdada başka yere alındı.</p>` : '')
        + s.uyarilar.map((u) => `<p class="kotu">${kacis(u)}</p>`).join('') : '')
      + `<button id="hazirla" class="${s && !s.engel ? '' : 'ana'}"${this.calisiyor ? ' disabled' : ''}>${this.calisiyor ? 'Hazırlanıyor…' : s && !s.engel ? 'Yeniden hazırla' : 'Kesime hazırla'}</button>`
      + `<div class="iki"><button id="gkaydet"${s && !s.engel ? '' : ' disabled'}>G-code'u kaydet</button><button id="makineye" class="${s && !s.engel ? 'ana' : ''}">Makineye geç</button></div></div>`;
    const el = (i) => this.kok.querySelector('#' + i), bagla = (i, f) => { if (el(i)) el(i).onclick = f; };
    this.kok.querySelector('.ust').scrollTop = kay; if (odak) this.kok.querySelector(odak)?.focus();
    if (this.belge.kilit) this.kok.querySelectorAll('select, input, button:not(#makineye)').forEach((b) => { b.disabled = true; });
    this.sekil.bagla();
    if (el('sac')) el('sac').onchange = (q) => { this.belge.receteSec(q.target.value || null); };
    this.kok.querySelectorAll('[data-sacno]').forEach((b) => { b.onclick = () => this.belge.yerlesimAyarla({ ...this.belge.yerlesim, no: Number(b.dataset.sacno) }); });
    bagla('hazirla', () => this.calistir()); bagla('gkaydet', () => this.kaydet()); bagla('makineye', () => this.makineye());
    bagla('receteDon', () => this.#ayarla({})); bagla('receteYaz', () => this.kaliciPenceresi(document.getElementById('pencere')));
    this.kok.querySelectorAll('[data-geri]').forEach((b) => { b.onclick = (q) => { q.preventDefault(); const d = { ...this.belge.kesim }; delete d[b.dataset.geri]; this.#ayarla(d); }; });
    bagla('bosluk', () => { const k = bosluklariKapat(this.belge.sekiller, 1); if (k.sayi) { this.belge.degistir(k.sekiller); this.calistir(); } else this.bildir('1 mm\'den küçük boşluk yok. Kırmızı uçlara bak.', true); });
    this.degisince?.();
  };
  // Bu işte değiştirilen değerleri kalıcı yazar: sac değerleri reçeteye, kafa/prob/güvenli yükseklik gibi olanlar bütün saclara
  kaliciPenceresi(d) {
    const r = this.recete, x = this.belge.kesim, t = temel(r, this.ayar), e = this.etkin; if (e.hata) { this.bildir(e.hata, true); return; }
    const ad = (f, v) => (f.sec ? f.sec.find(([s]) => s === v)[1] : `${kisa(v)} ${f.birim}`), l = (yer) => AYAR_ALANLARI.filter((f) => f.yer === yer && f.k in x && gecerli(f.k, t, x)).map((f) => `<tr><td>${alanAdi(f, t, x)}</td><td>${ad(f, t[f.k])} → ${ad(f, x[f.k])}</td></tr>`).join(''), sac = l('sac'), mak = l('makine');
    d.innerHTML = `<form method="dialog"><h2>Kalıcı yapılsın mı?</h2>${sac ? `<p><b>${kacis(r.ad)}</b> reçetesine yazılacak:</p><table class="oz">${sac}</table>` : ''}${mak ? `<p><b>Bütün saclar</b> için geçerli olacak:</p><table class="oz">${mak}</table>` : ''}<p id="kHata" class="kotu" role="alert"></p><div class="alt"><button type="button" id="vazgec">Vazgeç</button><button type="button" class="ana" id="tamam">Yaz</button></div></form>`;
    d.querySelector('#vazgec').onclick = () => d.close();
    d.querySelector('#tamam').onclick = async () => {
      const k = kalici(r, this.ayar, x), l2 = this.receteler.map((q) => (q === r ? k.recete : q));
      try { if (sac) { await this.pk.yaz('receteler', JSON.stringify(l2, null, 2)); this.receteler = l2; } if (mak) { await this.pk.yaz('ayar', JSON.stringify(k.ayar, null, 2)); this.ayar = k.ayar; } } catch (h) { d.querySelector('#kHata').textContent = 'Kaydedilemedi: ' + h.message; this.goster(); return; }
      d.close(); this.#ayarla({}); this.bildir('Yazıldı');
    };
    d.showModal();
  }
  async kaydet() {
    const s = this.sonuc; if (!s || s.engel) { if (this.calisiyor) this.bildir('Hazırlanıyor, bitince yeniden bas'); return; }
    const ad = (this.belge.yol?.split(/[\\/]/).pop().replace(/\.plazma$/i, '') || 'parca') + (s.sac ? '-sac' + (s.sac.no + 1) : '') + '.gcode';
    try { const y = await this.pk.kaydet('gcode', s.gcode, ad); if (y) this.bildir('Kaydedildi: ' + y); } catch (e) { this.bildir('Kaydedilemedi: ' + e.message, true); }
  }

  // ---- Makine ayarları. ilk: köşe seçilmeden kapanmaz ----
  ayarPenceresi(d, ilk = false) {
    const a = this.ayar; let kose = a.kose;
    d.innerHTML = `<form method="dialog"><h2>${ilk ? 'Makinenin sıfır köşesi nerede?' : 'Makine ayarları'}</h2><p>Makinenin önünde durup masaya bak. İş sıfırını hangi köşeye alıyorsun?</p>
      <div class="masa">${['bl', 'br', 'fl', 'fr'].map((k) => `<button type="button" data-k="${k}">${KOSE_ADI[k]}</button>`).join('')}<span>ön taraf (sen buradasın)</span></div>
      ${ilk ? '' : `<label class="f">Güvenli yükseklik (mm)<input id="gz" inputmode="decimal" value="${kisa(a.guvenliZ)}"></label><label class="b">Prob satırları<textarea id="prob" rows="5" spellcheck="false">${kacis(a.prob)}</textarea></label><button type="button" id="probHazir">Prob satırlarını ilk hâline getir</button>`}
      <p id="aHata" class="kotu" role="alert"></p><div class="alt">${ilk ? '' : '<button type="button" id="vazgec">Vazgeç</button>'}<button type="button" class="ana" id="tamam">Tamam</button></div></form>`;
    const el = (i) => d.querySelector('#' + i), isaretle = () => d.querySelectorAll('[data-k]').forEach((b) => { b.classList.toggle('acikDugme', b.dataset.k === kose); b.setAttribute('aria-pressed', b.dataset.k === kose); });
    d.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { kose = b.dataset.k; isaretle(); }; }); isaretle();
    d.oncancel = (e) => { if (ilk) e.preventDefault(); };
    if (!ilk) { el('vazgec').onclick = () => d.close(); el('probHazir').onclick = () => { el('prob').value = hazirAyar().prob; }; }
    el('tamam').onclick = async () => {
      const y = { ...a, kose, ...(ilk ? {} : { guvenliZ: sayiOku(el('gz').value), prob: el('prob').value.trim() }) }, h = ayarDogrula(y);
      if (h) { el('aHata').textContent = h; return; }
      try { await this.pk.yaz('ayar', JSON.stringify(y, null, 2)); } catch (e) { el('aHata').textContent = 'Kaydedilemedi: ' + e.message; return; }
      this.ayar = y; this.gecersiz(); d.close();
    };
    if (!d.open) d.showModal();
  }

  recetePenceresi(d) {
    let l = structuredClone(this.receteler);
    const metin = (k) => k === 'ad' || k === 'not', oku = () => { d.querySelectorAll('tr[data-r]').forEach((tr) => tr.querySelectorAll('input').forEach((i) => { const k = i.dataset.k; l[+tr.dataset.r][k] = metin(k) ? i.value.trim() : i.value.trim() === '' ? '' : sayiOku(i.value); })); };
    const ciz = () => {
      d.innerHTML = `<form method="dialog"><h2>Sac reçeteleri</h2><p>Değerler başlangıç noktasıdır; kendi torcuna ve deneme kesimlerine göre düzelt.</p><div class="kaydirma"><table><tr>${ALANLAR.map(([, t]) => `<th>${t}</th>`).join('')}<th></th></tr>${l.map((r, i) => `<tr data-r="${i}">${ALANLAR.map(([k, t]) => `<td><input data-k="${k}" aria-label="${t}" class="${metin(k) ? 'uzun' : ''}" value="${kacis(r[k] ?? '')}"></td>`).join('')}<td class="sag"><button type="button" data-c="${i}">Kopyala</button> <button type="button" data-s="${i}">Sil</button></td></tr>`).join('')}</table></div><p id="rHata" class="kotu" role="alert"></p><div class="alt"><button type="button" id="hazir">Hazır değerlere dön</button><span class="bos"></span><button type="button" id="vazgec">Vazgeç</button><button type="button" class="ana" id="tamam">Kaydet</button></div></form>`;
      const el = (i) => d.querySelector('#' + i);
      d.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { oku(); const r = l[+b.dataset.c]; l.splice(+b.dataset.c + 1, 0, { ...r, id: 'm' + Date.now(), ad: r.ad + ' (kopya)' }); ciz(); }; });
      d.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { oku(); if (l.length > 1) l.splice(+b.dataset.s, 1); ciz(); }; });
      el('hazir').onclick = () => { l = hazirReceteler(); ciz(); el('rHata').textContent = 'Kaydet\'e basınca kendi değerlerinin yerine geçer.'; };
      el('vazgec').onclick = () => d.close();
      el('tamam').onclick = async () => {
        oku(); const i = l.findIndex((r) => dogrula(r)); if (i >= 0) { el('rHata').textContent = (l[i].ad || (i + 1) + '. satır') + ': ' + dogrula(l[i]); return; }
        try { await this.pk.yaz('receteler', JSON.stringify(l, null, 2)); } catch (e) { el('rHata').textContent = 'Kaydedilemedi: ' + e.message; return; }
        this.receteler = l; this.gecersiz(); this.yer?.goster(); d.close();
      };
    };
    ciz(); if (!d.open) d.showModal();
  }
}
