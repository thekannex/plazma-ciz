// "Tek şekil" sekmesi: tıklanan kesim çizgisinin kendi ayarları ve giriş noktası. Değerler şeklin içinde saklanır (sekilayar.js).
import { coz } from '../geo/analiz.js';
import { kutu, uzak, icinde, alan, parcaUzak } from '../geo/sekil.js';
import { kont } from '../belge.js';
import { temel } from '../kesimayar.js';
import { SEKIL_ALANLARI, ozel, silik, ozYaz, sekilEtkin, girisNokta, girisYeri } from '../sekilayar.js';
import { kacis, sayiOku } from './panel.js';
import { RENK, kisa } from './tuval.js';

const EN_COK = 200, YESIL = '#137a45';

// Kesim çizgileri: { key, sekilId, konturNo, delik, pts, ad, k: bbox }
function cizgiler(s) {
  const c = coz(s);
  return [...c.delikler, ...c.dislar].map((o) => {
    const pts = o.kontur.pts, k = kutu([o.kontur]), w = k[2] - k[0], h = k[3] - k[1], daire = pts.length > 11 && Math.abs(w - h) < 0.1 && Math.abs(alan(pts) / (Math.PI * w * h / 4) - 1) < 0.01, delik = o.derinlik % 2 === 1;
    return { key: o.sekilId + ',' + o.konturNo, sekilId: o.sekilId, konturNo: o.konturNo, delik, pts, k, ad: (delik ? 'Delik ' : 'Dış kenar ') + (daire ? 'Ø' + kisa(w) : `${kisa(w)} × ${kisa(h)}`) };
  });
}

export class SekilSekmesi {
  acik = false; secim = []; yerSec = false; #l = null; #kaynak = null; #yanlis = null; #surukle = null;
  constructor(hz) { this.hz = hz; this.belge = hz.belge; }
  liste() {
    const s = this.belge.sekiller; if (this.#kaynak === s) return this.#l;
    this.#kaynak = s; this.#l = cizgiler(s);
    const var_ = new Set(this.#l.map((o) => o.key)); this.secim = this.secim.filter((q) => var_.has(q));
    return this.#l;
  }
  // Yalnız ayar değişti, geometri aynı: listeyi yeniden çözme
  #yaz(sekiller) { this.liste(); const l = this.#l; this.hz.ayarIsi(() => { this.#kaynak = sekiller; this.#l = l; this.belge.degistir(sekiller, []); }); }
  #sekil(o) { return this.belge.sekiller.find((s) => s.id === o.sekilId); }
  secili() { const k = new Set(this.secim); return k.size ? this.liste().filter((o) => k.has(o.key)) : []; }
  #oz(o) { return ozel(this.#sekil(o), o.konturNo, this.belge.receteId); }
  #degistir(l, f) {
    if (this.belge.kilit) return; if (this.hz.yer?.gecerli) l = l.flatMap((o) => this.hz.yer.esler(o.sekilId).map((sekilId) => ({ ...o, sekilId }))); const m = new Map(); for (const o of l) { if (!m.has(o.sekilId)) m.set(o.sekilId, []); m.get(o.sekilId).push(o); }
    this.#yaz(this.belge.sekiller.map((s) => (m.get(s.id) ?? []).reduce((q, o) => ozYaz(q, o.konturNo, f(ozel(q, o.konturNo, this.belge.receteId), o), this.belge.receteId), s)));
  }
  // Silinen yol kesilmez, çizimde kalır ve geri getirilebilir. Seçimdekiler silinir; yapacak bir şey yoksa false
  #silikMi(o) { return silik(this.#sekil(o), o.konturNo); }
  silinen() { return this.belge.sekiller.some((s) => Object.values(s.oz ?? {}).some((z) => z.sil)) ? this.liste().filter((o) => this.#silikMi(o)) : []; }
  sil() {
    const l = this.secili().filter((o) => !this.#silikMi(o)); if (!l.length || this.belge.kilit) return false;
    this.#degistir(l, (z) => ({ ...z, sil: true })); this.secim = []; this.yerSec = false; this.#yanlis = null; this.hz.goster(); this.hz.tuval.ciz();
    this.hz.bildir((l.length > 1 ? l.length + ' yol silindi' : l[0].ad + ' yolu silindi') + ', kesilmeyecek. Listeden geri getirebilirsin.'); return true;
  }
  #geriGetir(l) { this.#degistir(l, ({ sil: _, ...z }) => z); this.hz.goster(); this.hz.tuval.ciz(); }
  #kesim(o) {
    const s = this.hz.sonuc, i = s?.kesimler?.findIndex((k) => (s.kaynak ? s.kaynak.get(k.sekilId).includes(o.sekilId) : k.sekilId === o.sekilId) && k.konturNo === o.konturNo) ?? -1; if (i < 0) return null; const k = { ...s.kesimler[i], no: i + 1 };
    if (s.kaynak) { const g = this.hz.yer.girisi(o.sekilId, o.konturNo); if (!g) return null; k.temas = girisNokta(o.pts, g); } return k; // sacdaki kopyanın girişi, çizimdeki yerinde
  }
  // Sac görünürken kopyaların çizgileri
  #sL = null; #sacListe() { const q = this.hz.tuval.sahne; if (this.#sL?.q !== q) this.#sL = { q, l: cizgiler(q) }; return this.#sL.l; }

  // ---- tuval ----
  #bul(t, p) {
    const L = this.hz.sacda ? this.#sacListe() : this.liste(), q = t.dunya(p), tol = 9 / t.v.s; let e = null, bd = tol, ic = null, ba = Infinity;
    for (const o of L) {
      if (q[0] < o.k[0] - tol || q[0] > o.k[2] + tol || q[1] < o.k[1] - tol || q[1] > o.k[3] + tol) continue;
      const u = o.pts.reduce((m, a, i) => Math.min(m, parcaUzak(q, a, o.pts[(i + 1) % o.pts.length])), Infinity); if (u < bd) { bd = u; e = o; }
      if (icinde(q, o.pts)) { const a = alan(o.pts); if (a < ba) { ba = a; ic = o; } }
    }
    if (!e) { const k = this.hz.sonuc?.kesimler?.find((q) => uzak(t.ekran(q.p), p) < 11); if (k) e = L.find((o) => o.sekilId === k.sekilId && o.konturNo === k.konturNo); }
    const o = e ?? ic; if (!o || !this.hz.sacda) return o; const s = t.sahne.find((z) => z.id === o.sekilId).kaynak[0]; return this.liste().find((z) => z.sekilId === s && z.konturNo === o.konturNo);
  }
  tikla(t, p, cok) {
    if (this.belge.kilit) return;
    if (this.yerSec && this.secim.length) { this.#girisAyarla(t, p); this.yerSec = false; this.hz.goster(); t.ciz(); return; }
    const o = this.#bul(t, p); this.#yanlis = null; this.yerSec = false;
    if (!o) this.secim = cok ? this.secim : []; else { this.secim = !cok ? [o.key] : this.secim.includes(o.key) ? this.secim.filter((k) => k !== o.key) : [...this.secim, o.key]; this.acik = true; }
    this.hz.goster(); t.ciz();
  }
  // Tutamağın yeri: sürüklenen > seçilen > motorun kendi koyduğu
  #yeri(o) {
    if (this.#surukle) return girisNokta(o.pts, this.#surukle); const z = this.#oz(o); if (z.giris) return girisNokta(kont(this.#sekil(o))[o.konturNo].pts, z.giris);
    const k = this.#kesim(o); return k ? girisYeri(o.pts, k.temas).p : null;
  }
  tut(t, p) { const [o] = this.secili(); if (!o || this.hz.sacda || this.belge.kilit || this.#silikMi(o)) return false; const y = this.#yeri(o); if (!y || uzak(t.ekran(y), p) > 13) return false; this.#surukle = girisYeri(o.pts, y).giris; return true; }
  surukle(t, p) { const [o] = this.secili(); this.#surukle = girisYeri(o.pts, t.dunya(p), 10 / t.v.s).giris; t.ciz(); }
  surukleBitti(yaz) { const g = this.#surukle; this.#surukle = null; const l = this.secili(); if (yaz && g && l.length) this.#girisYaz(l, girisNokta(l[0].pts, g), g); this.hz.tuval.ciz(); }
  #girisAyarla(t, p) { const l = this.secili(), y = girisYeri(l[0].pts, t.dunya(p), 10 / t.v.s); this.#girisYaz(l, y.p, y.giris); }
  // Birden çok seçiliyse aynı biçimdeki (nokta sayısı aynı) çizgilere de aynı yer yazılır
  #girisYaz(l, p, g) {
    const ham = (o) => kont(this.#sekil(o))[o.konturNo].pts, n = ham(l[0]).length, y = girisYeri(ham(l[0]), p).giris;
    this.#degistir(l.filter((o) => o === l[0] || ham(o).length === n), (z) => ({ ...z, giris: y }));
  }
  imlec(t, p) { if (this.yerSec) return 'crosshair'; const [o] = this.secili(), y = o && this.#yeri(o); if (y && uzak(t.ekran(y), p) < 13) return 'grab'; return !this.hz.sacda && this.liste().length <= 500 && this.#bul(t, p) ? 'pointer' : null; }
  esc() { if (this.yerSec) this.yerSec = false; else if (this.secim.length) this.secim = []; else return false; this.hz.goster(); this.hz.tuval.ciz(); return true; }
  birak() { if (!this.secim.length && !this.acik) return; this.secim = []; this.yerSec = false; this.acik = false; this.#yanlis = null; this.hz.goster(); }
  ipucu() { return this.yerSec ? 'Girişin değeceği yere tıkla: köşelere ve kenar ortalarına yapışır · Esc: vazgeç' : this.secim.length ? 'Yeşil halkayı sürükle: giriş noktası · Shift ile tıkla: birden çok şekil · ⌫: yolu sil · Esc: bırak' : ''; }
  ciz(t, fare) {
    if (this.silinen().length) { const c = t.cx, m = new Map(t.sekiller.map((s) => [s.id, s])); c.setLineDash([7 / t.v.s, 6 / t.v.s]); t.sekilCiz((this.hz.sacda ? this.#sacListe() : this.liste()).filter((o) => silik(m.get(o.sekilId), o.konturNo)).map((o) => ({ pts: o.pts, closed: true })), '#fbfcfd', 3.5); c.setLineDash([]); } // silinen yol kesik çizgi
    const l = this.secili(); if (!l.length || this.hz.sacda) return; const c = t.cx; t.sekilCiz(l.map((o) => ({ pts: o.pts, closed: true })), RENK.secili, 3, 'rgba(47,125,225,.10)');
    const halka = (p, dolu) => { const q = t.ekran(p); c.beginPath(); c.arc(q[0], q[1], 8, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = YESIL; c.stroke(); if (dolu) t.nokta(p, YESIL, 4); };
    const y = this.#silikMi(l[0]) ? null : this.#yeri(l[0]); if (y) halka(y, this.#surukle || !!this.#oz(l[0]).giris);
    if (this.yerSec && fare) t.nokta(girisYeri(l[0].pts, t.dunya(fare), 10 / t.v.s).p, YESIL, 5);
  }

  // ---- panel ----
  ozet() { const n = this.belge.sekiller.reduce((t, s) => t + Object.keys(s.oz ?? {}).filter((k) => { const z = ozel(s, k, this.belge.receteId); return z.giris || Object.keys(z.d).length; }).length, 0); return n ? `<p class="acik"><b>${n}</b> şeklin kendi ayarı var, bu değerler onlarınkini değiştirmez. <button type="button" class="bag" data-sil="hepsi">Özel ayarları sil</button></p>` : ''; }
  silinenOzet() { const n = this.silinen().length; return n ? `<p class="acik"><b>${n}</b> yol silindi, kesilmeyecek. <button type="button" class="bag" data-silgeri="hepsi">Hepsini geri getir</button></p>` : ''; }
  html(r, e) {
    if (!r) return '<p class="acik">Önce <b>Bütün şekiller</b> bölümünden sac seç.</p>';
    const l = this.secili(); if (!l.length) return this.#listeHtml();
    const kalan = l.filter((o) => !this.#silikMi(o)), bas = `<div class="sBas"><button type="button" data-sekilbirak aria-label="Listeye dön">‹</button><b>${l.length > 1 ? l.length + ' şekil seçili' : kacis(l[0].ad)}</b>`, geri = kalan.length < l.length ? `<p class="acik">${l.length > 1 ? l.length - kalan.length + ' tanesinin yolu' : 'Bu yol'} silindi, kesilmeyecek.</p><button type="button" data-silgeri="secili">Geri getir</button>` : '';
    if (!kalan.length) return bas + '</div>' + geri;
    const t = temel(e.recete, e.ayar), oz = l.map((o) => this.#oz(o)), ilk = l[0], k = l.length === 1 ? this.#kesim(ilk) : null, ayni = this.#benzer(ilk).filter((o) => !this.secim.includes(o.key)).length;
    const deger = (z, f) => z.d[f.k] ?? t[f.k], ad = (f, x) => (f.sec ? f.sec.find(([s]) => s === x)[1] : kisa(x)); let h = '', grup = '';
    for (const f of SEKIL_ALANLARI) {
      if (f.k === 'leadin' && oz.every((z) => (z.d.girisTur ?? t.girisTur) === 'off')) continue;
      const v = oz.map((z) => deger(z, f)), tek = v.every((x) => x === v[0]), deg = oz.some((z) => f.k in z.d), y = this.#yanlis?.k === f.k; if (f.grup !== grup) h += `<h3>${(grup = f.grup)}</h3>`;
      h += `<label class="ay${deg ? ' degisti' : ''}"><span>${f.ad}</span>` + (f.sec ? `<select data-o="${f.k}">${tek ? '' : '<option value="" selected>farklı</option>'}${f.sec.map(([s, m]) => `<option value="${s}"${tek && s === v[0] ? ' selected' : ''}>${m}</option>`).join('')}</select>` : `<input data-o="${f.k}" inputmode="decimal" class="${y ? 'yanlis' : ''}" placeholder="farklı" value="${y ? kacis(this.#yanlis.ham) : tek ? kisa(v[0]) : ''}"><i>${f.birim}</i>`)
        + (deg ? `<small>bütün şekillerde ${ad(f, t[f.k])} · <button type="button" data-ogeri="${f.k}">geri al</button></small>` : '') + '</label>';
    }
    const kucuk = l.some((o) => o.delik && Math.max(o.k[2] - o.k[0], o.k[3] - o.k[1]) - e.recete.kerf < Math.max(6, 2.5 * r.kalinlik)), secili = oz.some((z) => z.giris);
    const hata = this.#yanlis ? 'Kırmızı alana sayı yaz' : l.map((o, i) => sekilEtkin(e.recete, e.ayar, oz[i].d).hata).find(Boolean);
    return bas + `${k ? `<span class="acik">${k.no}. kesim</span>` : ''}</div>` + geri + `<button type="button" data-yolsil>${kalan.length > 1 ? kalan.length + ' yolu' : 'Bu yolu'} sil</button>`
      + (ayni ? `<button type="button" data-benzer>Aynısından ${ayni} tane daha var, onları da seç</button>` : '') + (hata ? `<p class="kotu" role="alert">${kacis(hata)}</p>` : '')
      + `<h3>Giriş noktası</h3><p class="acik">${secili ? 'Senin seçtiğin yerde.' : 'Program seçiyor.'} Giriş hep hurda tarafında kalır.</p><div class="iki"><button type="button" data-yersec class="${this.yerSec ? 'acikDugme' : ''}" aria-pressed="${this.yerSec}">${this.yerSec ? 'Şekle tıkla…' : 'Yerini seç'}</button><button type="button" data-yeroto${secili ? '' : ' disabled'}>Program seçsin</button></div>`
      + (kucuk ? '<p class="acik">Küçük delik: ortasından delinir ve yavaş kesilir. Buraya hız yazarsan o hız geçerli olur.</p>' : '') + h
      + (oz.some((z) => z.giris || Object.keys(z.d).length) ? '<button type="button" data-sil="secili">Özel ayarları sil</button>' : '');
  }
  #benzer(o) { return this.liste().filter((q) => q.delik === o.delik && q.ad === o.ad && q.pts.length === o.pts.length); }
  #listeHtml() {
    const l = this.liste().map((o) => ({ o, k: this.#kesim(o) })).sort((a, b) => (a.k?.no ?? 1e9) - (b.k?.no ?? 1e9)); if (!l.length) return '<p class="acik">Çizimde kapalı şekil yok.</p>';
    return this.silinenOzet() + `<p class="acik">Çizimde bir şekle ya da deliğe tıkla, veya listeden seç. Yazdığın değer yalnız ona uygulanır${this.hz.yer?.var_ ? ', yerleştirilmiş bütün kopyalarıyla birlikte' : ''}.</p><div class="sListe">` + l.slice(0, EN_COK).map(({ o, k }) => { const z = this.#oz(o); return `<button type="button" data-kontur="${o.key}"${z.sil ? ' class="silik"' : ''}><i class="${o.delik ? 'delik' : ''}">${k?.no ?? ''}</i><span>${kacis(o.ad)}</span><small>${z.sil ? 'silindi' : z.giris || Object.keys(z.d).length ? 'özel' : ''}</small></button>`; }).join('') + '</div>' + (l.length > EN_COK ? `<p class="acik">${l.length - EN_COK} şekil daha var, çizimden tıkla.</p>` : '');
  }
  #degisti(k, ham) {
    const f = SEKIL_ALANLARI.find((a) => a.k === k), v = f.sec ? ham : sayiOku(ham), l = this.secili(); if (!l.length || this.belge.kilit || (f.sec && !v)) return;
    if (!f.sec && ham.trim() === '') { this.hz.goster(); return; }
    if (!f.sec && !Number.isFinite(v)) { this.#yanlis = { k, ham }; this.hz.goster(); return; }
    const t = temel(this.hz.etkin.recete, this.hz.etkin.ayar)[k]; this.#yanlis = null;
    this.#degistir(l, (z) => { const d = { ...z.d }; if (v === t) delete d[k]; else d[k] = v; return { ...z, d }; }); this.hz.goster();
  }
  bagla() {
    const K = this.hz.kok, T = this.hz.tuval, tik = (q, f) => K.querySelectorAll(q).forEach((b) => { b.onclick = (e) => { e.preventDefault(); f(b.dataset); }; }), yenile = () => { this.hz.goster(); T.ciz(); };
    tik('[data-sekme]', (d) => { this.acik = d.sekme === '1'; this.yerSec = false; this.#yanlis = null; if (!this.acik) this.secim = []; yenile(); });
    tik('[data-kontur]', (d) => { this.secim = [d.kontur]; yenile(); }); tik('[data-sekilbirak]', () => { this.secim = []; this.yerSec = false; this.#yanlis = null; yenile(); });
    tik('[data-benzer]', () => { const [o] = this.secili(); this.secim = [o.key, ...this.#benzer(o).map((q) => q.key).filter((q) => q !== o.key)]; yenile(); });
    tik('[data-yersec]', () => { this.yerSec = !this.yerSec; yenile(); }); tik('[data-yeroto]', () => this.#degistir(this.secili(), (z) => ({ ...z, giris: null })));
    tik('[data-yolsil]', () => this.sil()); tik('[data-silgeri]', (d) => this.#geriGetir(d.silgeri === 'hepsi' ? this.silinen() : this.secili()));
    tik('[data-ogeri]', (d) => this.#degistir(this.secili(), (z) => { const y = { ...z.d }; delete y[d.ogeri]; return { ...z, d: y }; }));
    tik('[data-sil]', (d) => { this.#yanlis = null; this.#degistir(d.sil === 'hepsi' ? this.liste() : this.secili(), (z) => ({ sil: z.sil })); });
    K.querySelectorAll('[data-o]').forEach((i) => { i.onchange = () => { const { o } = i.dataset, v = i.value; setTimeout(() => this.#degisti(o, v)); }; });
  }
}
