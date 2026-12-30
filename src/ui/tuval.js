// Masa: görünüm (kaydır/yakınlaştır) ve çizim. Durağan şekiller öbek öbek Path2D olarak saklanır.
import { kont, kutusu, topKutu } from '../belge.js';
import { izgaraCizgi } from './yakala.js';
import { uzak } from '../geo/sekil.js';
import { dondurNokta } from '../makine/donus.js';

const RENK = { cizgi: '#28323d', secili: '#2f7de1', hata: '#c62828', dis: '#d9560b', delik: '#2f7de1', yakala: '#1d9e55' };
const CETVEL = 22;
export const kisa = (v) => Math.round(v * 100) / 100;

export class Tuval {
  v = { x: 150, y: 100, s: 2 }; W = 0; H = 0; hataOge = []; yolu = null; #obek = null; #raf = 0; ustCiz = () => {};
  // sahne: saca yerleştirilmiş kopyalar; varsa çizimin yerine onlar görünür
  #sahne = null; get sahne() { return this.#sahne; } set sahne(v) { if (v === this.#sahne) return; this.#sahne = v; this.#obek = null; this.#katman = null; this.ciz(); }
  get sekiller() { return this.#sahne ?? this.belge.sekiller; }
  izgaraAcik = true; fare = null; #katman = null; #katmanT = 0; #tasiniyor = false;
  constructor(cv, belge) {
    this.cv = cv; this.cx = cv.getContext('2d'); this.belge = belge;
    const yenile = () => { this.#obek = null; this.#katman = null; this.#tasiniyor = false; this.ciz(); };
    belge.addEventListener('belge-degisti', yenile);
    belge.addEventListener('secim-degisti', yenile);
    belge.addEventListener('onizleme', () => { if (!this.#tasiniyor) { this.#tasiniyor = true; this.#katman = null; } this.ciz(); });
    new ResizeObserver(() => this.boyut()).observe(cv.parentElement);
    this.boyut();
  }
  boyut() { const r = this.cv.parentElement.getBoundingClientRect(), D = devicePixelRatio || 1; this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * D); this.cv.height = Math.round(r.height * D); this.boya(); }
  ekran(p) { return [(p[0] - this.v.x) * this.v.s + this.W / 2, this.H / 2 - (p[1] - this.v.y) * this.v.s]; }
  dunya(p) { return [(p[0] - this.W / 2) / this.v.s + this.v.x, (this.H / 2 - p[1]) / this.v.s + this.v.y]; }
  gorunen() { const a = this.dunya([0, this.H]), b = this.dunya([this.W, 0]); return [a[0], a[1], b[0], b[1]]; }
  kaydir(dx, dy) { this.v.x += dx / this.v.s; this.v.y -= dy / this.v.s; this.ciz(); }
  yakinlas(f, p) { const a = this.dunya(p); this.v.s = Math.min(200, Math.max(0.02, this.v.s * f)); const b = this.dunya(p); this.v.x += a[0] - b[0]; this.v.y += a[1] - b[1]; this.ciz(); }
  sigdir(ek) {
    const l = this.sekiller, b = ek ?? (l.length ? topKutu(l) : [0, 0, 300, 200]);
    if (!Number.isFinite(b[0])) return;
    this.v = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min(60, Math.max(0.02, 0.82 * Math.min(this.W / Math.max(b[2] - b[0], 1), this.H / Math.max(b[3] - b[1], 1)))) };
    this.ciz();
  }
  ciz() { if (!this.#raf) this.#raf = requestAnimationFrame(() => { this.#raf = 0; this.boya(); }); }

  // Ekranda 0,5 px'ten sık noktalar atlanır
  yolEkle(P, k, en) { let q = null; k.pts.forEach((p, i) => { if (!i) P.moveTo(p[0], p[1]); else if (i === k.pts.length - 1 || uzak(p, q) > en) P.lineTo(p[0], p[1]); else return; q = p; }); if (k.closed) P.closePath(); }
  #obekler() {
    const kova = Math.ceil(Math.log2(this.v.s) * 2);
    if (this.#obek?.kova === kova) return this.#obek.l;
    const en = 0.5 / 2 ** (kova / 2), sec = new Set(this.#sahne ? [] : this.belge.secim), l = [];
    let o = null;
    for (const s of this.sekiller) {
      if (sec.has(s.id)) continue;
      if (!o || o.n >= 100) l.push((o = { n: 0, kapali: new Path2D(), acik: new Path2D(), b: [Infinity, Infinity, -Infinity, -Infinity] }));
      o.n++; const b = kutusu(s); o.b = [Math.min(o.b[0], b[0]), Math.min(o.b[1], b[1]), Math.max(o.b[2], b[2]), Math.max(o.b[3], b[3])];
      for (const k of kont(s)) this.yolEkle(k.closed ? o.kapali : o.acik, k, en);
    }
    this.#obek = { kova, l };
    return l;
  }
  // don: { derece, k: [x, y] } sac açısı, çizim k çevresinde dönük görünür. gizli: makinedeki dosya açıkken çizim gösterilmez
  don = null; gizli = false; once = () => {};
  cevir(p) { return this.don ? dondurNokta(p, this.don.derece, this.don.k) : p; }
  masa() { const { cx, v, don: d } = this, D = devicePixelRatio || 1; cx.setTransform(D * v.s, 0, 0, -D * v.s, D * (this.W / 2 - v.x * v.s), D * (this.H / 2 + v.y * v.s)); if (d) { cx.translate(d.k[0], d.k[1]); cx.rotate((d.derece * Math.PI) / 180); cx.translate(-d.k[0], -d.k[1]); } }
  duz() { const D = devicePixelRatio || 1; this.cx.setTransform(D, 0, 0, D, 0, 0); }
  nokta(p, renk, r) { const q = this.ekran(p), c = this.cx; c.fillStyle = renk; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill(); }
  sekilCiz(cs, renk, kalin, dolgu) {
    const P = new Path2D(), A = new Path2D(), { cx, v } = this; for (const k of cs) this.yolEkle(k.closed ? P : A, k, 0.3 / v.s);
    this.masa(); if (dolgu) { cx.fillStyle = dolgu; cx.fill(P, 'evenodd'); }
    cx.lineWidth = kalin / v.s; cx.strokeStyle = renk; cx.stroke(P); cx.stroke(A); this.duz();
  }

  boya() {
    const { cx, W, H, v } = this; if (!W || !H) return; this.once();
    this.duz(); cx.lineJoin = 'round'; cx.fillStyle = '#fbfcfd'; cx.fillRect(0, 0, W, H);
    const g = izgaraCizgi(v.s), G = this.gorunen();
    if (this.izgaraAcik) for (const [st, renk] of [[g, '#edf0f3'], [g * 5, '#dde3e8']]) {
      if ((G[2] - G[0]) / st > 2000) continue;
      cx.strokeStyle = renk; cx.lineWidth = 1; cx.beginPath();
      for (let x = Math.ceil(G[0] / st) * st; x <= G[2]; x += st) { const q = Math.round(this.ekran([x, 0])[0]) + 0.5; cx.moveTo(q, 0); cx.lineTo(q, H); }
      for (let y = Math.ceil(G[1] / st) * st; y <= G[3]; y += st) { const q = Math.round(this.ekran([0, y])[1]) + 0.5; cx.moveTo(0, q); cx.lineTo(W, q); }
      cx.stroke();
    }
    const o = this.ekran([0, 0]); cx.strokeStyle = '#9aa6b2'; cx.beginPath(); cx.moveTo(o[0], 0); cx.lineTo(o[0], H); cx.moveTo(0, o[1]); cx.lineTo(W, o[1]); cx.stroke();

    if (!this.gizli) { if (this.sekiller.length > 300) this.#katmanBas(); else this.#durgun(); }
    if (this.#tasiniyor) this.#secili();
    if (this.yolu && !this.gizli) this.#numaralar(G);
    if (this.hataOge.length && !this.gizli) {
      this.sekilCiz(this.hataOge, RENK.hata, 4);
      for (const k of this.hataOge.slice(0, 300)) if (!k.closed) [k.pts[0], k.pts[k.pts.length - 1]].forEach((p) => this.nokta(this.cevir(p), RENK.hata, 5));
    }
    this.ustCiz();
    this.#cetvel(G);
  }
  // Üstte ve solda cetvel, imlecin yeri işaretli
  #cetvel(G) {
    const { cx, W, H, v } = this, K = CETVEL; let st = 1; for (const q of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]) { st = q; if (q * v.s >= 55) break; }
    cx.fillStyle = '#f3f5f7'; cx.fillRect(0, 0, W, K); cx.fillRect(0, 0, K, H); cx.strokeStyle = '#8b96a1'; cx.fillStyle = '#4b5662'; cx.lineWidth = 1; cx.font = '10px system-ui'; cx.textAlign = 'left'; cx.textBaseline = 'top'; cx.beginPath();
    const d = st / 5, ciz = (b, son, f) => { for (let i = Math.ceil(b / d); i * d <= son; i++) f(i * d, i % 5 === 0); };
    ciz(G[0], G[2], (x, buyuk) => { const q = Math.round(this.ekran([x, 0])[0]) + 0.5; if (q < K) return; cx.moveTo(q, buyuk ? 4 : K - 5); cx.lineTo(q, K); if (buyuk) cx.fillText(kisa(x), q + 3, 3); });
    ciz(G[1], G[3], (y, buyuk) => { const q = Math.round(this.ekran([0, y])[1]) + 0.5; if (q < K) return; cx.moveTo(buyuk ? 4 : K - 5, q); cx.lineTo(K, q); if (buyuk) { cx.save(); cx.translate(3, q - 3); cx.rotate(-Math.PI / 2); cx.fillText(kisa(y), 0, 0); cx.restore(); } });
    cx.moveTo(K - 0.5, K); cx.lineTo(K - 0.5, H); cx.moveTo(K, K - 0.5); cx.lineTo(W, K - 0.5); cx.stroke();
    if (this.fare) { cx.fillStyle = RENK.secili; cx.fillRect(this.fare[0], 0, 1.5, K); cx.fillRect(0, this.fare[1], K, 1.5); }
    cx.fillStyle = '#f3f5f7'; cx.fillRect(0, 0, K - 1, K - 1);
  }
  // CAD'deki yakalama işaretleri: uç kare, orta üçgen, merkez daire, çeyrek baklava
  isaret(p, tur) {
    const [x, y] = this.ekran(p), c = this.cx, r = 6; c.strokeStyle = RENK.yakala; c.lineWidth = 2; c.beginPath();
    if (tur === 'orta') { c.moveTo(x, y - r); c.lineTo(x + r, y + r - 1); c.lineTo(x - r, y + r - 1); c.closePath(); } else if (tur === 'merkez') c.arc(x, y, r, 0, 7); else if (tur === 'çeyrek') { c.moveTo(x, y - r - 1); c.lineTo(x + r + 1, y); c.lineTo(x, y + r + 1); c.lineTo(x - r - 1, y); c.closePath(); } else c.rect(x - r, y - r, 2 * r, 2 * r);
    c.stroke();
  }
  // Yerinde duran her şey: şekiller, seçim, takım yolu
  #durgun() {
    const { cx, v } = this, G = this.don ? [-Infinity, -Infinity, Infinity, Infinity] : this.gorunen(), soluk = !!this.yolu; this.masa();
    for (const q of this.#obekler()) {
      if (q.b[2] < G[0] || q.b[0] > G[2] || q.b[3] < G[1] || q.b[1] > G[3]) continue;
      cx.fillStyle = 'rgba(90,105,120,.10)'; cx.fill(q.kapali, 'evenodd');
      cx.lineWidth = (soluk ? 1 : 1.7) / v.s; cx.strokeStyle = soluk ? '#8b96a1' : RENK.cizgi; cx.stroke(q.kapali); cx.strokeStyle = RENK.hata; cx.stroke(q.acik);
    }
    this.duz();
    if (!this.#tasiniyor) this.#secili();
    if (this.yolu) this.#takimYolu();
  }
  #secili() {
    const l = this.#sahne ? [] : this.belge.secili();
    for (let i = 0; i < l.length; i += 100) {
      const cs = l.slice(i, i + 100).flatMap(kont); this.sekilCiz(cs, RENK.secili, 2.4, 'rgba(47,125,225,.14)');
      for (const k of cs) if (!k.closed) [k.pts[0], k.pts[k.pts.length - 1]].forEach((p) => this.nokta(p, RENK.hata, 4));
    }
  }
  // Kalabalık çizimde durgun bölüm bir kez resme dökülür: kaydırırken resim taşınır, yakınlaştırırken büyütülür, durunca netleşir
  #katmanBas() {
    const { v, W, H } = this, D = devicePixelRatio || 1; let k = this.#katman;
    const uygun = k && k.yolu === this.yolu && k.don === this.don && k.W === W && k.H === H && k.D === D && v.s / k.v.s < 3 && k.v.s / v.s < 3
      && Math.abs(v.x - k.v.x) * k.v.s <= (k.en - W * k.v.s / v.s) / 2 + 1 && Math.abs(v.y - k.v.y) * k.v.s <= (k.boy - H * k.v.s / v.s) / 2 + 1;
    if (!uygun) k = this.#katmanYap(D);
    else if (k.v.s !== v.s) { clearTimeout(this.#katmanT); this.#katmanT = setTimeout(() => { this.#katman = null; this.ciz(); }, 120); }
    const o = v.s / k.v.s, m = this.ekran([k.v.x, k.v.y]), en = k.en * o, boy = k.boy * o;
    this.cx.drawImage(k.cv, m[0] - en / 2, m[1] - boy / 2, en, boy);
  }
  #katmanYap(D) {
    clearTimeout(this.#katmanT);
    const { cx, v, W, H } = this, cv = document.createElement('canvas'), en = Math.round(W * 1.6), boy = Math.round(H * 1.6);
    cv.width = en * D; cv.height = boy * D; const c2 = cv.getContext('2d'); c2.lineJoin = 'round';
    this.cx = c2; this.W = en; this.H = boy;
    try { this.#durgun(); } finally { this.cx = cx; this.W = W; this.H = H; }
    return (this.#katman = { cv, v: { ...v }, W, H, D, en, boy, yolu: this.yolu, don: this.don });
  }
  // yolu: { kerf, delik: Path2D, dis: Path2D, giris: Path2D, noktalar: [{p, delik}] } (çizim konumunda)
  #takimYolu() {
    const { cx, v } = this, y = this.yolu; this.masa(); cx.lineCap = 'round';
    for (const [P, r] of [[y.delik, RENK.delik], [y.dis, RENK.dis]]) {
      cx.globalAlpha = 0.22; cx.lineWidth = Math.max(y.kerf, 1 / v.s); cx.strokeStyle = r; cx.stroke(P);
      cx.globalAlpha = 1; cx.lineWidth = 1.6 / v.s; cx.stroke(P);
    }
    cx.lineWidth = 2.4 / v.s; cx.strokeStyle = RENK.yakala; cx.stroke(y.giris); cx.lineCap = 'butt'; this.duz();
  }
  #numaralar(G) {
    const { cx } = this, gor = this.yolu.noktalar.map((n, i) => ({ ...n, p: this.cevir(n.p), i })).filter(({ p }) => p[0] >= G[0] && p[0] <= G[2] && p[1] >= G[1] && p[1] <= G[3]);
    const yazi = gor.length <= 300; cx.font = '600 11px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const n of gor) { if (n.ozel) this.nokta(n.p, '#1d2530', yazi ? 11.5 : 4.5); this.nokta(n.p, n.delik ? RENK.delik : RENK.dis, yazi ? 9 : 3); if (yazi) { const q = this.ekran(n.p); cx.fillStyle = '#fff'; cx.fillText(n.i + 1, q[0], q[1]); } }
  }
}
export { RENK };
