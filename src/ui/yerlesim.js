// 2 Yerleşim: parça adetleri, sac ya da artık seçimi, yerleştirme, elle düzeltme, kesim sırası. Mantık src/yerlesim.js'te.
import { kont } from '../belge.js';
import { kutu } from '../geo/sekil.js';
import { KOSE_ADI } from '../ayar.js';
import * as Y from '../yerlesim.js';
import { artikBoyu } from '../artik.js';
import { kacis, sayiOku } from './panel.js';
import { RENK, kisa } from './tuval.js';
import { beklet } from './ertele.js';

const MOR = '#6b4fb3', EN_COK = 200, olcu = (w, h) => `${kisa(w)} × ${kisa(h)}`, yeniHal = () => Y.yerlesimOku({});

export class YerlesimEkrani {
  calisiyor = false; secili = null; sirada = null; hata = null; #gecici = null; #tut = null; #kotu = new Map(); #is = 0; #bellek = {}; #gecmis = []; #yanlis = null;
  constructor({ kok, belge, tuval, pk, raf, hz, bildir, kesime, yerlesime, ekle, masa, sor }) {
    Object.assign(this, { kok, belge, tuval, pk, raf, hz, bildir, kesime, yerlesime, ekle, masa, sor }); hz.yer = this;
    belge.addEventListener('belge-degisti', () => { this.#durdur(); this.secili = this.sirada = this.hata = null; this.#gecmis = []; this.#denetim(); this.goster(); });
    for (const o of ['yerlesim-degisti', 'yerlesim-isaret']) belge.addEventListener(o, () => { this.#denetim(); this.goster(); });
    raf.addEventListener('change', () => this.goster());
    kok.addEventListener('click', (e) => { const b = e.target.closest('[data-y]'); if (b && !b.disabled) this.#yap(b.dataset.y, b.dataset); });
    kok.addEventListener('change', (e) => { const i = e.target.closest('[data-g]'); if (i) setTimeout(() => this.#degisti(i.dataset.g, i.type === 'checkbox' ? i.checked : i.value, i.dataset)); });
    this.#denetim(); this.goster();
  }
  get hal() { return this.belge.yerlesim ?? yeniHal(); }
  get parcalar() { return Y.parcaBul(this.belge.sekiller); }
  get sonuc() { return this.#gecici ?? this.belge.yerlesim?.sonuc ?? null; }
  // var: bir yerleşim yapılmış. gecerli: çizim o günden beri değişmemiş
  get var_() { return !!this.belge.yerlesim?.sonuc; }
  get gecerli() { return this.var_ && this.belge.yerlesim.sonuc.imza === this.parcalar.imza; }
  get goruntu() { return !!this.#gecici || this.gecerli; }
  get no() { return this.#gecici ? 0 : this.hal.no; }
  get sac() { return this.sonuc?.saclar[this.no] ?? null; }
  // Sacı dolduracak parçalar. Birden çoksa adetleri orandır
  get doldur() { return this.parcalar.parcalar.filter((p) => this.hal.doldur.includes(p.key)).map((p) => p.key); }
  adedi(p) { return this.hal.adet[p.key] ?? p.adet; }
  #kopyalar() { const s = this.sac, g = this.sonuc.girisler, b = this.#bellek; if (b.s !== s || b.g !== g || b.p !== this.belge.sekiller) this.#bellek = { s, g, p: this.belge.sekiller, l: Y.kopyalar(s, this.parcalar.parcalar, g) }; return this.#bellek.l; }
  // Sacdaki kopyalar çizim şekli olarak (sürüklenen hariç)
  sekiller() { if (!this.goruntu || !this.sac) return null; this.#kopyalar(); const b = this.#bellek, t = this.#tut?.i ?? -1; if (b.t !== t) { b.t = t; b.q = Y.sacSekilleri(t < 0 ? this.sac : { ...this.sac, yer: this.sac.yer.filter((_, i) => i !== t) }, this.parcalar.parcalar, this.sonuc.girisler); } return b.q; }
  get kutu() { return this.goruntu && this.sac ? kutu([{ pts: this.sac.halka }]) : null; }
  #yaz(d, gecmis = false) { if (this.belge.kilit) return; if (gecmis) { this.#gecmis.push(this.belge.yerlesim); if (this.#gecmis.length > 100) this.#gecmis.shift(); } this.belge.yerlesimAyarla({ ...this.hal, ...d }); }
  geriAl() { if (this.#gecmis.length && !this.calisiyor && !this.belge.kilit) { this.secili = this.sirada = null; this.belge.yerlesimAyarla(this.#gecmis.pop()); } }
  // Kerften az aralık olmaz: bitişik iki parça birbirini yer
  #sinir(r) { const oz = this.belge.yerlesim?.sonuc?.oz ?? this.hal.ayar, k = this.#kerf(r); return { bosluk: Math.max(oz.bosluk, k), pay: Math.max(oz.pay, k) }; }
  #kerf(r) { return Math.max(r?.kerf ?? 0, ...this.belge.sekiller.flatMap((s) => Object.values(s.oz ?? {}).map((z) => z.d?.kerf ?? 0))); }
  #denetim() { this.#kotu = this.gecerli && this.sac ? Y.denetle(this.#kopyalar(), this.sac.halka, this.#sinir(this.hz.etkin.recete), null, this.sac.dolu) : new Map(); }

  // ---- yerleştir ----
  #durdur() { this.#is++; if (this.calisiyor) this.pk.yerlesDur(); this.calisiyor = false; this.#gecici = null; }
  #saclar() { const h = this.hal, l = h.artik.map((i) => this.raf.bul(i)).filter(Boolean).map((a) => ({ id: a.id, ad: a.ad, halka: a.halka, nokta: a.nokta, artik: true, ...(a.dolu ? { dolu: a.dolu } : {}) })); if (h.yeniSac || !l.length) l.push({ id: 'yeni', ad: `Yeni sac ${olcu(h.sac.w, h.sac.h)}`, halka: [[0, 0], [h.sac.w, 0], [h.sac.w, h.sac.h], [0, h.sac.h]], nokta: false }); return l; }
  #oz() { const h = this.hal; return { doldur: this.doldur, bas: h.ayar.bas, dizi: h.ayar.dizi, bosluk: h.ayar.bosluk, pay: h.ayar.pay, don: h.ayar.don, adet: Object.fromEntries(this.parcalar.parcalar.map((p) => [p.key, this.adedi(p)])), sac: this.#saclar().map((s) => s.id + JSON.stringify(s.halka)).join() }; }
  async yerlestir() {
    if (this.belge.kilit || this.calisiyor) return; const e = this.hz.etkin, P = this.parcalar; this.hata = null; this.secili = this.sirada = null;
    const dur = (m, konturlar = []) => { this.calisiyor = false; this.#gecici = null; this.hata = { m, konturlar }; this.goster(); };
    if (this.#yanlis) return dur('Kırmızı alana sayı yaz'); if (P.engel) return dur(P.engel, P.konturlar); if (!e.recete) return dur('Önce sac cinsini seç: giriş ve kerf ona göre.'); if (e.hata) return dur(e.hata);
    const oz = this.#oz(), D = oz.doldur, saclar = this.#saclar(), secili = P.parcalar.filter((p) => oz.adet[p.key] > 0 || D.includes(p.key)), kerf = this.#kerf(e.recete), aralik = { bosluk: Math.max(oz.bosluk, kerf), pay: Math.max(oz.pay, kerf) }; if (!secili.length) return dur('Yerleştirilecek parça yok');
    const no = ++this.#is; this.calisiyor = true; this.hz.oto = false; this.hz.gecersiz(); this.goster(); // eski yerleşimin G-code'u ortada kalmasın
    try {
      const G = await Y.girisleriBul(secili, e.recete, e.ayar, (i) => this.pk.uret(i)); if (no !== this.#is) return; if (G.engel) return dur(G.engel, G.konturlar);
      const yap = (r) => ({ imza: P.imza, kimlik: Date.now(), oz, girisler: G.girisler, sigmayan: r.sigmayan, saclar: r.saclar.map((s) => { const q = saclar.find((k) => k.id === s.id), sac = { ad: q.ad, halka: q.halka, nokta: q.nokta, artik: q.artik ? q.id : null, ...(q.dolu ? { dolu: q.dolu } : {}), yer: s.yer }; return this.#sirala(sac, P.parcalar, G.girisler, this.hal.ayar.sira); }) });
      const r = await this.pk.yerles({ ...aralik, don: oz.don, kose: Y.basKose(this.hal.ayar, e.ayar.kose), dizi: oz.dizi, doldur: D, sure: 30000, sessiz: 4000, saclar: saclar.map(({ id, ad, halka, artik, dolu }) => ({ id, ad, halka, artik: !!artik, dolu })), parcalar: secili.map((p) => ({ id: p.key, adet: D.includes(p.key) ? Math.max(1, oz.adet[p.key]) : oz.adet[p.key], kerf, halkalar: p.sekiller.flatMap(kont).map((k) => k.pts.map(([x, y]) => [x - p.b[0], y - p.b[1]])), girisler: G.girisler[p.key].map((g) => g.yol) })) }, (iyi) => { if (no === this.#is && iyi.saclar.length) { this.#gecici = yap(iyi); this.goster(); } });
      if (no !== this.#is) return; this.calisiyor = false; this.#gecici = null;
      // Motorun sonucuna güvenilmez: adet, çakışma, taşma, girişler ayrıca denetlenir
      const S = yap(r), adet = Object.fromEntries(secili.map((p) => [p.key, oz.adet[p.key]])); if (Y.adetDenetle(r, adet, D).length) return dur('Yerleştirme denetimden geçmedi: parça adedi tutmuyor'); if (!S.saclar.length) return dur('Hiçbir parça bu saca sığmıyor. Sacı büyüt ya da kenar payını azalt.');
      if (S.saclar.some((s) => Y.denetle(Y.kopyalar(s, P.parcalar, G.girisler), s.halka, aralik, null, s.dolu).size)) return dur('Yerleştirme denetimden geçmedi: çakışma var. Aralığı artırıp yeniden dene.');
      if (this.belge.kilit) return dur('Bu arada kesim başladı, yeni yerleşim uygulanmadı. Kesim bitince yeniden yerleştir.');
      this.#yaz({ sonuc: S, no: 0 }, true);
    } catch (h) { if (no === this.#is) dur(h.message); }
  }
  #sirala(sac, parcalar, girisler, tur) { const l = Y.kopyalar(sac, parcalar, girisler), a = this.hal.ayar, o = Y.otoSira(l, a.bas === 'oto' ? Y.sifirYeri(sac, this.hz.ayar.kose) : Y.koseYeri(sac, a.bas), tur); return { ...sac, yer: o.map((i) => sac.yer[i]) }; }
  #yerYaz(yer, no = this.no) { const S = this.belge.yerlesim.sonuc; this.#yaz({ sonuc: { ...S, saclar: S.saclar.map((s, i) => (i === no ? { ...s, yer } : s)) } }, true); }
  // Bir kopyanın yeri değişti: içteki yine önce kesilsin
  #tasi(i, y) { const yer = this.sac.yer.map((q, k) => (k === i ? y : q)), o = Y.siraDuzelt(Y.kopyalar({ yer }, this.parcalar.parcalar, this.sonuc.girisler), yer.map((_, k) => k)); this.secili = o.indexOf(i); this.#yerYaz(o.map((k) => yer[k])); }
  cevir() { const i = this.secili; if (i === null || !this.gecerli || this.belge.kilit) return; const y = this.sac.yer[i], b = this.#kopyalar()[i].b0, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; this.#tasi(i, { ...y, deg: (y.deg + 90) % 360, dx: c[0] - (y.dy - c[1]), dy: c[1] + (y.dx - c[0]) }); }

  // ---- kesime ----
  // → { sekiller, sac, bilgi } ya da { engel, konturlar }. Sac cinsi değiştiyse girişler yeniden bulunur ve yerleşim onlarla yeniden denetlenir
  async kesim(recete, ayar) {
    if (this.calisiyor) return { engel: 'Yerleştirme sürüyor. Bitmesini bekle ya da 2 Yerleşim\'de "Yeter, bunu kullan"a bas.', konturlar: [] };
    if (!this.gecerli) return { engel: 'Çizim yerleştirmeden sonra değişti. 2 Yerleşim\'de yeniden yerleştir ya da yerleşimi kaldır.', konturlar: [], cizimde: true };
    const hepsi = this.parcalar.parcalar, S = this.belge.yerlesim.sonuc, sac = this.sac, no = this.no, P = hepsi.filter((p) => sac.yer.some((y) => y.p === p.key)), not = []; if (S.oz.adet && hepsi.some((p) => (S.oz.adet[p.key] ?? 0) !== this.adedi(p))) not.push('Parça adedi yerleştirmeden sonra değişti: sacda eski adet var. Yenisi için 2 Yerleşim\'de yeniden yerleştir.');
    if (sac.artik && !sac.bitti && !this.raf.bul(sac.artik)) not.push(`"${sac.ad}" artık rafta yok, daha önce kesilmiş olabilir.`); const G = await Y.girisleriBul(P, recete, ayar, (i) => this.pk.uret(i)); if (G.engel) return { engel: G.engel, konturlar: G.konturlar, cizimde: true };
    const l = Y.kopyalar(sac, P, G.girisler), kotu = Y.denetle(l, sac.halka, this.#sinir(recete), null, sac.dolu); if (kotu.size) return { engel: `${kotu.size} parça bu sac cinsi ve giriş ayarıyla yerine sığmıyor. 2 Yerleşim'de yeniden yerleştir.`, konturlar: [...kotu.keys()].flatMap((i) => l[i].ks) };
    const o = Y.siraDuzelt(l, l.map((_, i) => i)), d = { ...sac, yer: o.map((i) => sac.yer[i]) }, b = kutu([...l.map((k) => ({ pts: [[k.b[0], k.b[1]], [k.b[2], k.b[3]]] })), ...(sac.dolu ?? []).map((pts) => ({ pts }))]), e = Math.max(3, 2 * recete.kerf), kalan = Y.kalanSac(sac.halka, [b[0] - e, b[1] - e, b[2] + e, b[3] + e]);
    const sekiller = Y.sacSekilleri(d, P, G.girisler);
    return { not, sekiller, kayit: (kesimler) => Y.kesimKaydi(d.yer, P, G.girisler, sekiller, kesimler, recete.kerf), sac: { halka: sac.halka, dolu: sac.dolu, sifir: Y.sifirYeri(sac, ayar.kose), nokta: sac.nokta, bekle: this.hal.ayar.bekle }, bilgi: { kimlik: S.kimlik, no, adet: S.saclar.length, ad: sac.ad, artik: sac.artik, nokta: sac.nokta, halka: sac.halka, dolu: sac.dolu ?? [], olcu: olcu(...artikBoyu(sac)), kalan: kalan && Y.rafBicimi(kalan, ayar.kose), kalinlik: recete.kalinlik } };
  }
  girisi(id, no) { for (const p of this.parcalar.parcalar) for (const k of p.kaynak) { const i = k.indexOf(id); if (i >= 0) return this.sonuc?.girisler[p.key]?.find((g) => g.i === i && g.no === no)?.giris ?? null; } return null; }
  esler(id) { for (const p of this.parcalar.parcalar) for (const k of p.kaynak) if (k.includes(id)) return p.kaynak.map((q) => q[k.indexOf(id)]); return [id]; }
  kesildi(b) { const S = this.belge.yerlesim?.sonuc; return S?.kimlik === b.kimlik && !!S.saclar[b.no]?.bitti; }
  // Kesim gerçekten bitti (kuru çalıştırma değil): kullanılan artık raftan düşer, kalanı rafa koymak sorulur, sıradaki saca geçilir
  async bitti(b) {
    try { if (b.artik) await this.raf.sil(b.artik); } catch (e) { this.bildir('Kesilen artık raftan düşülemedi: ' + e.message, true); }
    this.#gecmis = []; // geri alınca "kesildi" işareti kaybolmasın
    const y = this.belge.yerlesim; if (y?.sonuc?.kimlik === b.kimlik) { const saclar = y.sonuc.saclar.map((s, i) => (i === b.no ? { ...s, bitti: true } : s)), sira = saclar.findIndex((s) => !s.bitti), n = { ...y, artik: y.artik.filter((i) => i !== b.artik), sonuc: { ...y.sonuc, saclar } }; this.belge.yerlesimIsaretle(n); if (sira >= 0) { this.sonraki = { kimlik: b.kimlik, no: sira }; this.#sonrakine(); } }
    if (!b.kalan) return; const [w, h] = artikBoyu(b.kalan), a = await this.rafSor('Kalanı rafa koy', `<p>Kesilen yerin yanında <b>${olcu(w, h)} mm</b> sac kalıyor. Kalanı kesip ayırınca sonraki işlerde seçebilirsin.</p>`, { ad: `Artık ${olcu(w, h)}`, malzeme: localStorage.getItem('artikMalzeme') ?? '', kalinlik: b.kalinlik }, 'Rafa koy', 'Koyma'); if (!a) return;
    try { await this.raf.ekle({ ...a, ...b.kalan }); this.bildir('Rafa kondu: ' + a.ad); } catch (e) { this.bildir('Rafa konamadı: ' + e.message, true); }
  }
  // Kesim kilidi açılınca
  #sonrakine() { const s = this.sonraki; if (!s) return; if (this.belge.kilit) { setTimeout(() => this.#sonrakine(), 200); return; } this.sonraki = null; if (this.belge.yerlesim?.sonuc?.kimlik === s.kimlik) { this.#yaz({ no: s.no }); this.bildir(`Bu sac bitti. Sıradaki: ${s.no + 1}. sac. Kesimden önce yeniden hazırla.`); } }
  // Ad, malzeme, kalınlık sorar. Pencere doluysa boşalmasını bekler
  async rafSor(baslik, ic, v, evet, hayir) {
    for (let hata = ''; ;) {
      while (document.querySelector('dialog[open]')) await new Promise((r) => setTimeout(r, 200));
      if (!(await this.sor(baslik, `${ic}<label class="f">Ad<input id="aAd" class="genis" maxlength="60" value="${kacis(v.ad)}"></label><label class="f">Malzeme<input id="aMal" class="genis" maxlength="40" placeholder="siyah sac" value="${kacis(v.malzeme)}"></label><label class="f">Kalınlık (mm)<input id="aKal" inputmode="decimal" value="${v.kalinlik ?? ''}"></label>${hata ? `<p class="kotu" role="alert">${hata}</p>` : ''}`, evet, hayir))) return null;
      const el = (i) => document.getElementById(i).value.trim(), k = el('aKal') ? sayiOku(el('aKal')) : null; v = { ad: el('aAd'), malzeme: el('aMal'), kalinlik: k }; if (k === null || k > 0 && k < 200) { localStorage.setItem('artikMalzeme', v.malzeme); return v; } hata = 'Kalınlık sayı olmalı'; v.kalinlik = '';
    }
  }
  // Yarım kalan kesimin sacı, kesilmiş yerleriyle rafa girer ve sac olarak seçilir; adetler hâlâ gereken parçalara iner. b: kesimin sac kaydı,
  // n: kesilen çizgi sayısı, yarim: n. çizgiye de başlanmış. secim: durduğu yeri kullanıcı seçti, yarım olup olmadığı sorulur. → yapıldı mı
  async yarimKullan(b, n, yarim, secim = false) {
    const h = Y.yarimSac(b.kesim, n, yarim, b.dolu), S = this.belge.yerlesim?.sonuc, ayni = S?.kimlik === b.kimlik && this.gecerli, w = artikBoyu(b);
    const a = await this.rafSor('Yarım kalan sacı kullan', `<p>Kesilen ve yarım kalan yerler <b>dolu</b> sayılır, yeni parçalar boş yerlere konur. ${h.biten} parça bitti, ${b.kesim.yer.length - h.biten} parça kaldı${h.yarimParca ? ` (${h.yarimParca} tanesi başlanmış, baştan kesilecek)` : ''}.</p>${secim ? '<label class="onay"><input type="checkbox" id="yYarim" checked> Seçtiğim kontura başlanmış olabilir, yeri boş bırakılsın</label>' : ''}<p class="acik">Bundan sonra bu kesime kaldığı yerden devam edilemez.</p>`, { ad: `Yarım ${olcu(...w)}`, malzeme: localStorage.getItem('artikMalzeme') ?? '', kalinlik: b.kalinlik }, 'Sacı kullan', 'Vazgeç'); if (!a) return false;
    const dolu = secim && !document.getElementById('yYarim').checked ? Y.yarimSac(b.kesim, n, false, b.dolu).dolu : h.dolu, yeni = await this.raf.ekle({ ...a, halka: b.halka, nokta: b.nokta, dolu }); if (b.artik) await this.raf.sil(b.artik);
    this.#durdur(); this.secili = this.sirada = this.hata = null; this.#gecmis = []; const H = this.hal; if (!ayni) { this.#yaz({ artik: [yeni.id], yeniSac: false }); return true; }
    // Başka kesilmemiş saclar varsa onların parçaları da hâlâ gerekir
    const diger = S.saclar.filter((s, i) => i !== b.no && !s.bitti), adet = Object.fromEntries(this.parcalar.parcalar.map((p) => [p.key, h.kalan[p.key] ?? 0])); for (const y of [...diger.flatMap((s) => s.yer), ...S.sigmayan]) if (y.p in adet) adet[y.p]++;
    this.#yaz({ adet, doldur: [], artik: [yeni.id, ...H.artik.filter((i) => i !== b.artik && this.raf.bul(i) && diger.some((s) => s.artik === i))], yeniSac: diger.some((s) => !s.artik), sonuc: null, no: 0 }); return true;
  }
  // Torçla tanıtılan artık: hemen sac olarak seçilir
  artikSec(id) { this.#yaz({ artik: [id], yeniSac: false }); }

  // ---- fare, klavye ----
  // Malzemesine basılan parça; yoksa boşluğuna (flanşın ortası) basılan en küçük parça
  #vur(p) { let e = -1, ea = Infinity, d = -1, da = Infinity; this.#kopyalar().forEach((k, i) => { const b = k.b0; if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) return; const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ea && Y.malzemede(p, k.ks)) { ea = a; e = i; } else if (a < da && k.ks.some((q) => Y.icindeMi(p, q.pts))) { da = a; d = i; } }); return e < 0 ? d : e; }
  bas(p) {
    if (!this.gecerli || this.calisiyor || this.belge.kilit || !this.sac) return false; const i = this.#vur(p);
    if (this.sirada) { if (i < 0) return false; this.sirada = this.sirada.includes(i) ? this.sirada.filter((q) => q !== i) : [...this.sirada, i]; this.goster(); return true; }
    if (i < 0) { if (this.secili !== null) { this.secili = null; this.goster(); } return false; }
    this.secili = i; this.#tut = { i, p, yer: this.sac.yer[i], oldu: false }; this.goster(); return true;
  }
  surukle(p) { const t = this.#tut; if (!t) return; const y = { ...this.sac.yer[t.i], dx: this.sac.yer[t.i].dx + Math.round(p[0] - t.p[0]), dy: this.sac.yer[t.i].dy + Math.round(p[1] - t.p[1]) }; t.oldu = true; t.yer = y; const l = [...this.#kopyalar()]; l[t.i] = Y.kopya(y, this.parcalar.parcalar.find((q) => q.key === y.p), this.sonuc.girisler[y.p]); t.kotu = Y.denetle(l, this.sac.halka, this.#sinir(this.hz.etkin.recete), t.i, this.sac.dolu); this.tuval.ciz(); }
  birak(yaz) { const t = this.#tut; this.#tut = null; if (t?.oldu && yaz && (t.yer.dx !== this.sac.yer[t.i].dx || t.yer.dy !== this.sac.yer[t.i].dy)) this.#tasi(t.i, t.yer); else this.goster(); }
  imlec(p) { return !this.gecerli || this.calisiyor || this.#vur(p) < 0 ? null : this.sirada ? 'pointer' : 'move'; }
  tus(e) {
    if (e.key === 'Escape') { if (this.sirada) this.sirada = null; else if (this.secili !== null) this.secili = null; else return false; this.goster(); return true; }
    if (this.secili === null || !this.gecerli || this.belge.kilit || this.sirada) return false; if (e.key.toLowerCase() === 'r') { this.cevir(); return true; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return false; const k = e.shiftKey ? 10 : 1, y = this.sac.yer[this.secili]; this.#tasi(this.secili, { ...y, dx: y.dx + d[0] * k, dy: y.dy + d[1] * k }); return true;
  }
  ipucu() { return this.calisiyor ? 'Yerleştiriliyor, daha iyisi bulundukça görünür' : !this.gecerli ? 'Adetleri ve sacı seç, "Yerleştir"e bas. Tek parça kesecekken bu adım atlanır.' : this.sirada ? 'Parçalara kesilecekleri sırayla tıkla · Esc: vazgeç' : this.secili !== null ? 'Sürükle: taşı · R: 90° çevir · oklar: 1 mm (Shift: 10 mm) · Esc: bırak' : 'Parçayı sürükle: taşı. Boş yerden sürükle: masayı kaydır.'; }
  sacCiz(t) { const s = this.sac; if (!s || !this.goruntu) return; t.sekilCiz([{ pts: s.halka, closed: true }], '#5a6570', 2); for (const pts of s.dolu ?? []) t.sekilCiz([{ pts, closed: true }], '#8a949e', 1, 'rgba(90,101,112,.38)'); if (s.nokta) t.nokta(t.cevir(s.halka[0]), '#14713c', 6); }
  // Dizmenin başladığı köşe ve ilk ilerlediği yön: sacın dışında ok
  #yonOku(t) {
    const a = this.hal.ayar, k = Y.basKose(a, this.hz.ayar.kose), p = t.ekran(Y.koseYeri(this.sac, k)), X = a.dizi === 'x', sx = k[1] === 'r' ? -1 : 1, sy = k[0] === 'b' ? 1 : -1, c = t.cx, o = X ? [p[0], p[1] - sy * 13] : [p[0] - sx * 13, p[1]], u = X ? [sx, 0] : [0, sy], e = [o[0] + u[0] * 70, o[1] + u[1] * 70];
    c.strokeStyle = c.fillStyle = MOR; c.lineWidth = 3; c.beginPath(); c.moveTo(...o); c.lineTo(...e); c.stroke(); c.beginPath(); c.moveTo(e[0] + u[0] * 11, e[1] + u[1] * 11); c.lineTo(e[0] + u[1] * 6, e[1] + u[0] * 6); c.lineTo(e[0] - u[1] * 6, e[1] - u[0] * 6); c.fill(); c.beginPath(); c.arc(...o, 5, 0, 7); c.fill();
  }
  ciz(t) {
    if (!this.goruntu || !this.sac) return; this.#yonOku(t); const c = t.cx, l = this.#kopyalar(), T = this.#tut?.oldu ? this.#tut : null, kotu = T ? T.kotu ?? new Map() : this.#gecici ? new Map() : this.#kotu;
    if (T) { const y = T.yer, k = Y.kopya(y, this.parcalar.parcalar.find((q) => q.key === y.p), this.sonuc.girisler[y.p]); t.sekilCiz([...k.ks, ...k.gs.map((pts) => ({ pts }))], RENK.secili, 2, 'rgba(47,125,225,.16)'); }
    const al = (i) => (T?.i === i ? Y.kopya(T.yer, l[i].parca, l[i].girisler) : l[i]); if (l.length <= 400) t.sekilCiz(l.flatMap((k, i) => (T?.i === i ? [] : k.gs.map((pts) => ({ pts })))), RENK.yakala, 2);
    if (this.secili !== null && l[this.secili] && !T) t.sekilCiz(l[this.secili].ks, RENK.secili, 2.6, 'rgba(47,125,225,.16)'); if (kotu.size) t.sekilCiz([...kotu.keys()].flatMap((i) => al(i).ks), RENK.hata, 3, 'rgba(198,40,40,.22)');
    if (l.length > 300) return; c.font = '600 11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    l.forEach((k, i) => { const b = al(i).b0, n = this.sirada ? this.sirada.indexOf(i) + 1 : i + 1, p = al(i).ks[0].pts[0]; if (!n || (b[2] - b[0]) * t.v.s < 16) return; const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], q = Y.malzemede(m, al(i).ks) ? m : [p[0] + (m[0] - p[0]) * 0.12, p[1] + (m[1] - p[1]) * 0.12]; t.nokta(q, this.sirada ? RENK.yakala : kotu.has(i) ? RENK.hata : MOR, 9.5); const e = t.ekran(q); c.fillStyle = '#fff'; c.fillText(n, e[0], e[1]); });
  }

  // ---- panel ----
  #degisti(g, v, d) {
    if (this.belge.kilit) return; const h = this.hal, a = h.ayar, n = typeof v === 'string' ? sayiOku(v) : null; this.#yanlis = null; const ay = (k, x) => this.#yaz({ ayar: { ...a, [k]: x } }), kotu = () => { this.#yanlis = { g: g + (d.key ?? ''), ham: v }; this.goster(); };
    if (g === 'recete') this.belge.receteSec(v || null); else if (g === 'adet') { if (!Number.isInteger(n) || n < 0 || n > 999) return kotu(); this.#yaz({ adet: { ...h.adet, [d.key]: n } }); }
    else if (g === 'doldur') { const k = Number(d.key); this.#yaz({ doldur: v ? [...this.doldur, k] : this.doldur.filter((i) => i !== k) }); } else if (g === 'w' || g === 'h') { if (!(n >= 20 && n <= 20000)) return kotu(); this.#yaz({ sac: { ...h.sac, [g]: n } }); } else if (g === 'yeni') this.#yaz({ yeniSac: v }); else if (g === 'artik') this.#yaz({ artik: v ? [...h.artik.filter((i) => this.raf.bul(i)), d.id] : h.artik.filter((i) => i !== d.id && this.raf.bul(i)) });
    else if (g === 'bosluk' || g === 'pay') { if (!(n >= 0 && n <= 200)) return kotu(); ay(g, n); } else if (g === 'don' || g === 'bekle') ay(g, Number(v)); else if (g === 'bas' || g === 'dizi') ay(g, v); else if (g === 'sira') { const S = this.belge.yerlesim?.sonuc; this.#yaz({ ayar: { ...a, sira: v }, ...(S && this.gecerli ? { sonuc: { ...S, saclar: S.saclar.map((s) => this.#sirala(s, this.parcalar.parcalar, S.girisler, v)) } } : {}) }); }
  }
  async #yap(y, d) {
    try {
      if (y === 'yerlestir') await this.yerlestir(); else if (y === 'dur') this.pk.yerlesDur(); else if (y === 'kesime') this.kesime(); else if (y === 'ekle') this.ekle(); else if (y === 'cevir') this.cevir(); else if (y === 'sac') { this.secili = this.sirada = null; this.#yaz({ no: Number(d.no) }); }
      else if (y === 'kaldir') { this.secili = this.sirada = null; this.#yaz({ sonuc: null, no: 0 }, true); } else if (y === 'sira') { this.sirada = []; this.secili = null; this.goster(); } else if (y === 'siraTamam') { const s = this.sirada, l = this.#kopyalar(), o = Y.siraDuzelt(l, [...s, ...l.map((_, i) => i).filter((i) => !s.includes(i))]); this.sirada = null; this.#yerYaz(o.map((i) => this.sac.yer[i])); if (s.some((i, k) => o[k] !== i)) this.bildir('Deliğin içindeki parça hep dışındakinden önce kesilir, sıra buna göre düzeltildi.'); }
      else if (y === 'artikSil') { const a = this.raf.bul(d.id); if (a && await this.sor('Artık raftan silinsin mi?', `<p><b>${kacis(a.ad)}</b></p>`, 'Sil')) await this.raf.sil(d.id); } else if (y === 'artikDuzelt') { const a = this.raf.bul(d.id), v = a && await this.rafSor('Artığı düzelt', '', a, 'Kaydet'); if (v) await this.raf.duzelt(d.id, v); }
      else if (y === 'eski') { const e = await this.pk.eskiArtik(); if (e) { const n = await this.raf.iceAl(JSON.parse(e)); this.bildir(n ? n + ' artık alındı. Eski programdaki liste olduğu gibi duruyor.' : 'Alınacak yeni artık yok.'); } }
    } catch (e) { this.bildir(e instanceof SyntaxError ? 'Bu dosya eski programın artık listesi değil' : e.message, true); }
  }
  goster = () => {
    this.hz.gorunus?.(); if (document.body.dataset.adim !== '4' || beklet(this.goster)) return;
    const h = this.hal, a = h.ayar, kb = Y.basKose(a, this.hz.ayar.kose), P = this.parcalar, D = this.doldur, r = this.hz.recete, e = this.hz.etkin, K = this.kok, ae = document.activeElement, odak = K.contains(ae) && ae.dataset.g ? `[data-g="${ae.dataset.g}"]${ae.dataset.key ? `[data-key="${ae.dataset.key}"]` : ''}` : null, kay = K.querySelector('.ust')?.scrollTop ?? 0, kilit = this.belge.kilit || this.calisiyor;
    const sayi = (g, v, ek = '', id = g) => `<input data-g="${g}" ${ek} inputmode="decimal" class="${this.#yanlis?.g === id ? 'yanlis' : ''}" value="${this.#yanlis?.g === id ? kacis(this.#yanlis.ham) : kisa(v)}">`, sec = (g, l, v) => `<select data-g="${g}">${l.map(([k, ad]) => `<option value="${k}"${k === v ? ' selected' : ''}>${ad}</option>`).join('')}</select>`;
    const artiklar = this.raf.liste.map((q) => { const f = q.kalinlik && r && q.kalinlik !== r.kalinlik; return `<div class="artik"><label><input type="checkbox" data-g="artik" data-id="${kacis(q.id)}"${h.artik.includes(q.id) ? ' checked' : ''}><span><b>${kacis(q.ad)}</b><small class="${f ? 'kotu' : ''}">${olcu(...artikBoyu(q))}${q.kalinlik ? `, ${kisa(q.kalinlik)} mm` : ''}${q.malzeme ? ', ' + kacis(q.malzeme) : ''}${q.nokta ? ', köşeli' : ''}${q.dolu ? ', bir kısmı kesik' : ''}</small></span></label><button data-y="artikDuzelt" data-id="${kacis(q.id)}" aria-label="Düzelt" title="Düzelt">✎</button><button data-y="artikSil" data-id="${kacis(q.id)}" aria-label="Sil" title="Sil">✕</button></div>`; }).join('');
    const S = this.sonuc, g = this.goruntu, sac = this.sac, M = this.masa(), secS = this.#saclar(), buyuk = M && secS.filter((q) => { const [w, y] = artikBoyu(q); return w > M[0] + 1 || y > M[1] + 1; }), kerf = this.#kerf(e.recete), farkli = g && !this.#gecici && JSON.stringify({ doldur: [], bas: 'oto', dizi: 'y', ...S.oz }) !== JSON.stringify(this.#oz()), eski = this.var_ && !this.gecerli;
    let alt = this.hata ? `<p class="kotu" role="alert">${kacis(this.hata.m)}</p>` : '';
    if (g && sac) {
      const l = this.#kopyalar(), dolu = l.reduce((t, k) => t + k.ks.reduce((q, c) => q + alanIsaretli(c.pts, k.ks), 0), 0) / Math.max(1, alanS(sac.halka) - (sac.dolu ?? []).reduce((q, c) => q + alanS(c), 0)), sig = new Map(); for (const q of S.sigmayan) sig.set(q.p, (sig.get(q.p) ?? 0) + 1);
      if (S.oz.doldur?.length || S.saclar.length > 1) { const n = new Map(); for (const k of l) n.set(k.parca.key, (n.get(k.parca.key) ?? 0) + 1); alt += `<div class="sayim">${[...n].map(([k, q]) => `<p><b>${q}</b> × ${kacis(P.parcalar.find((p) => p.key === k)?.ad ?? '')}</p>`).join('')}</div>`; }
      if (S.saclar.length > 1) alt += `<div class="cip sacSec" role="group" aria-label="Sac">${S.saclar.map((q, i) => `<button data-y="sac" data-no="${i}" class="${i === this.no ? 'acikDugme' : ''}" aria-pressed="${i === this.no}">${i + 1}. sac${q.bitti ? ' ✓' : ''}</button>`).join('')}</div>`;
      alt += `<p><b>${l.length}</b> parça, ${sac.dolu ? 'sacın boş yerinin' : 'sacın'} <b>%${Math.round(dolu * 100)}</b>'i dolu<br><span class="acik">${kacis(sac.ad)}${sac.nokta ? '. Sıfır: yeşil noktalı köşe, sac rafa konduğu yönde dursun.' : ''}${sac.dolu ? '. Gri yerler kesilmiş: sac masada kesildiği yönde dursun.' : ''}</span></p>` + (sac.bitti ? '<p class="acik">Bu sac kesildi.</p>' : '');
      if (sig.size) alt += `<div class="kutu"><h3>Sığmayan ${S.sigmayan.length} parça</h3>${[...sig].map(([k, n]) => `<p>${n} × ${kacis(P.parcalar.find((p) => p.key === k)?.ad ?? '')}</p>`).join('')}</div>`;
      if (this.#kotu.size && !this.#gecici) alt += `<p class="kotu" role="alert">Kırmızı ${this.#kotu.size} parça: ${[...new Set(this.#kotu.values())].join(', ').toLowerCase()}. Bu hâliyle kesilmez.</p>`; if (farkli && !kilit) alt += '<p class="kotu">Adet, doldurma, sac, yön ya da aralık değişti: uygulamak için yeniden yerleştir.</p>';
      if (!this.calisiyor) alt += this.sirada ? `<p>Sırayla tıkla: <b>${this.sirada.length}</b> seçildi. Kalanlar arkadan gelir.</p><button class="ana" data-y="siraTamam">Sıra tamam</button>` : `<div class="iki"><button data-y="cevir"${this.secili === null ? ' disabled' : ''}>90° çevir</button><button data-y="sira">Sırayı ben vereyim</button></div>`;
    } else if (eski) alt += '<p class="kotu" role="alert">Çizim değişti, eski yerleşim artık geçersiz. Yeniden yerleştir ya da kaldır.</p>';
    alt += this.calisiyor ? '<button class="ana" data-y="dur">Yeter, bunu kullan</button>' : `<button class="${g && !farkli ? '' : 'ana'}" data-y="yerlestir">${g ? 'Yeniden yerleştir' : 'Yerleştir'}</button>`; if (!this.calisiyor) alt += `<div class="iki">${this.var_ ? '<button data-y="kaldir">Yerleşimi kaldır</button>' : ''}<button data-y="kesime" class="${g && !farkli ? 'ana' : ''}"${this.#kotu.size ? ' disabled' : ''}>${this.var_ ? 'Kesime geç' : 'Atla, kesime geç'}</button></div>`;
    K.innerHTML = `<div class="ust"><h3>Parçalar</h3>${P.engel ? `<p class="kotu">${kacis(P.engel)}</p>` : P.parcalar.length ? P.parcalar.slice(0, EN_COK).map((p) => `<div class="parcaK"><label class="parca"><span>${kacis(p.ad)}<small>${olcu(p.w, p.h)}</small></span>${sayi('adet', this.adedi(p), `data-key="${p.key}" aria-label="${kacis(p.ad)} adedi"${D.length === 1 && D[0] === p.key ? ' disabled' : ''}`, 'adet' + p.key)}<i>${D.length > 1 && D.includes(p.key) ? 'oran' : 'adet'}</i></label><label class="onay"><input type="checkbox" data-g="doldur" data-key="${p.key}"${D.includes(p.key) ? ' checked' : ''}> Sacı doldur</label></div>`).join('') + (P.parcalar.length > EN_COK ? `<p class="acik">${P.parcalar.length - EN_COK} çeşit daha var, çizimdeki adetleriyle yerleşir.</p>` : '') : '<p class="acik">Çizimde parça yok.</p>'}${D.length ? `<p class="acik">${D.length > 1 ? 'İşaretliler yazdığın oranda sığdığı kadar konur, kalan boşluğa hangisi sığarsa o eklenir.' : 'İşaretli parça sığdığı kadar konur.'}${P.parcalar.length > D.length ? ' Öbürleri yazdığın adet kadar.' : ''} Yalnız seçili saclar dolar, yenisi açılmaz.</p>` : ''}<button data-y="ekle">DXF ekle…</button>
      <h3>Sac</h3><select data-g="recete" aria-label="Sac cinsi" class="tam"><option value="">Sac cinsini seç…</option>${this.hz.receteler.map((q) => `<option value="${kacis(q.id)}"${q === r ? ' selected' : ''}>${kacis(q.ad)}</option>`).join('')}</select>
      <label class="onay"><input type="checkbox" data-g="yeni"${h.yeniSac || !h.artik.some((i) => this.raf.bul(i)) ? ' checked' : ''}> Yeni sac</label><div class="sacBoy">${sayi('w', h.sac.w, 'aria-label="Sac eni, mm"')}<i>×</i>${sayi('h', h.sac.h, 'aria-label="Sac boyu, mm"')}<i>mm</i></div>${buyuk?.length ? `<p class="kotu">${kacis(buyuk[0].ad)} masaya sığmıyor: makinenin alanı ${olcu(...M)} mm.</p>` : ''}
      <h3>Artık rafı</h3>${artiklar || '<p class="acik">Raf boş. Kesim bitince kalan sac buraya konabilir, ya da 4 Makine\'de "Artık sac tanıt" ile köşelerini torçla göster.</p>'}${artiklar ? '<p class="acik">İşaretlediğin artıklar yeni sacdan önce kullanılır.</p>' : ''}<button data-y="eski">Eski programdan al…</button>
      <h3>Yerleştirme yönü</h3><label class="ay yon"><span>Başla</span>${sec('bas', [['oto', `Sıfır köşesi${KOSE_ADI[this.hz.ayar.kose] ? ` (${KOSE_ADI[this.hz.ayar.kose].toLowerCase()})` : ''}`], ...['fl', 'fr', 'bl', 'br'].map((k) => [k, KOSE_ADI[k]])], a.bas)}</label><label class="ay yon"><span>İlerle</span>${sec('dizi', [['y', `Önce ${kb[0] === 'b' ? 'arkadan öne' : 'önden arkaya'} (Y)`], ['x', `Önce ${kb[1] === 'r' ? 'sağdan sola' : 'soldan sağa'} (X)`]], a.dizi)}</label>
      <h3>Ayar</h3><label class="ay"><span>Parça aralığı</span>${sayi('bosluk', a.bosluk)}<i>mm</i></label><label class="ay"><span>Kenar payı</span>${sayi('pay', a.pay)}<i>mm</i></label>${kerf && Math.min(a.bosluk, a.pay) < kerf ? `<p class="acik">Kerf ${kisa(kerf)} mm: daha azı uygulanmaz.</p>` : ''}<label class="ay"><span>Döndürme</span>${sec('don', Y.DON, a.don)}</label><label class="ay"><span>Kesim sırası</span>${sec('sira', Y.SIRA, a.sira)}</label><label class="ay"><span>Soğuma beklemesi</span>${sec('bekle', Y.BEKLE.map((b) => [b, b ? b + ' sn' : 'Yok']), a.bekle)}</label></div><div class="altlik">${alt}</div>`;
    K.querySelector('.ust').scrollTop = kay; if (kilit) K.querySelectorAll('.ust :is(input, select, button)').forEach((b) => { b.disabled = true; }); if (this.belge.kilit) K.querySelectorAll('.altlik button:not([data-y=kesime])').forEach((b) => { b.disabled = true; }); if (odak) K.querySelector(odak)?.focus(); this.tuval.ciz();
  };
}
const alanS = (p) => { let t = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; t += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(t) / 2; };
// Delik eksi, parça artı sayılır
const alanIsaretli = (p, ks) => (ks.reduce((n, k) => n + (k.pts !== p && Y.icindeMi(p[0], k.pts) ? 1 : 0), 0) % 2 ? -1 : 1) * alanS(p);
