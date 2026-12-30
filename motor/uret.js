// G-code üretimi: eski CAM'in değiştirilmemiş dosyaları (motor/legacy) vm içinde, arayüz yerine
// sahte $ / document / localStorage ile çalışır. Eski dosyalar hatayı yutup ham G-code'a düşer;
// burada her console.error üretimi durdurur.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HEDEF } from './kopyala.js';

export const KOSELER = { fl: 'sol on', fr: 'sag on', bl: 'sol arka', br: 'sag arka' };
const ANA = ['lib/threejs/three.min.js', 'js/plazma-geom.js', 'js/advanced-cam-gcode.js', 'js/plazma-leadio.js', 'js/plazma-material.js',
  'js/plazma-joints.js', 'js/plazma-ramp.js', 'js/plazma-arcs.js', 'js/plazma-quality.js'];
const ISCI = ['lib/threejs/three.min.js', 'lib/clipperjs/clipper_unminified.js', 'workers/toolpath/worker/toolpathworker.js'];

export class MotorHatasi extends Error {
  constructor(mesaj, konturlar = []) { super(mesaj); this.name = 'MotorHatasi'; this.mesaj = mesaj; this.konturlar = konturlar; }
}

let boz = null;
export function _bozTest(ad) { boz = ad; } // yalnız test: adı verilen eski işleyiciyi bozar

const betikler = new Map();
function yukle(ctx, dosya) {
  if (!betikler.has(dosya)) betikler.set(dosya, new vm.Script(readFileSync(join(HEDEF, dosya), 'utf8'), { filename: dosya }));
  betikler.get(dosya).runInContext(ctx);
}

function ortam({ alan = {}, depo = {}, hatalar, uyarilar }) {
  const q = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : q), apply: () => q });
  const $ = (s) => {
    if (typeof s === 'function') return undefined; // $(function(){...}): arayüz kurulumu, gerekmez
    const id = typeof s === 'string' && s[0] === '#' ? s.slice(1) : null;
    if (id && id in alan) return { val: () => alan[id], is: () => false, length: 1 };
    return { val: () => undefined, is: () => false, length: 0, html: () => q, prop: () => q, addClass: () => q, removeClass: () => q };
  };
  $.extend = (...a) => Object.assign(...a);
  const yaz = (...a) => a.map((x) => (x && x.message) || String(x)).join(' ');
  return {
    console: { log() {}, info() {}, warn() {}, debug() {}, error: (...a) => hatalar.push(yaz(...a)) },
    $, Metro: { toast: { create: (m) => uyarilar.push(String(m).replace(/<[^>]+>/g, '')) } },
    document: { getElementById: (id) => ({ value: alan[id] ?? '' }) },
    localStorage: { getItem: (k) => (k in depo ? depo[k] : null), setItem() {} },
    navigator: { userAgent: '' }, setTimeout, clearTimeout, performance,
    printLog() {}, postMessage() {}, importScripts() {}, addEventListener() {},
  };
}

function kur(alan, depo) {
  const hatalar = [], uyarilar = [];
  // Ofset işçisi: window ve document OLMAMALI (dosya buna bakıp işçi kipine girer)
  const W = ortam({ hatalar, uyarilar });
  delete W.document;
  W.self = W;
  vm.createContext(W);
  ISCI.forEach((d) => yukle(W, d));
  // Ana CAM
  const M = ortam({ alan, depo, hatalar, uyarilar });
  M.window = M; M.self = M; M.toolpathsInScene = [];
  M.date = { yyyymmdd: () => { const t = new Date(); return [t.getFullYear(), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')].join('-'); } };
  vm.createContext(M);
  ANA.forEach((d) => yukle(M, d));
  for (const ad of ['generateGcode', 'prepgcodefile', 'plazmaPostProcess', 'plazmaRampLeadin', 'plazmaArcFit', 'plazmaQualityPrep', 'plazmaTpOpts', 'plazmaWorkBounds'])
    if (typeof M[ad] !== 'function') throw new MotorHatasi('Motor yüklenemedi: ' + ad);
  if (typeof W.getToolpaths !== 'function') throw new MotorHatasi('Motor yüklenemedi: getToolpaths');
  if (boz) M[boz] = () => { throw new Error('test: ' + boz); };
  return { W, M, hatalar, uyarilar };
}

// Bütün konturları sıfır köşesinin çeyreğine, kenar payıyla taşır
// sifir: iş sıfırının çizimdeki yeri (yerleşimde sacın köşesi); verilmezse iş, köşeye kenar payıyla yanaştırılır
export function yerlestir(konturlar, recete, ayar, sifir = null) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of konturlar) for (const [x, y] of c.pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  const pay = Math.max(10, 2 * recete.leadin + 2 + recete.kerf, ...konturlar.map((c) => (c.ozel ? 2 * c.ozel.recete.leadin + 2 + c.ozel.recete.kerf : 0)));
  const kayma = sifir ? [-sifir[0] || 0, -sifir[1] || 0] : [ayar.kose[1] === 'r' ? -pay - b[2] : pay - b[0], ayar.kose[0] === 'b' ? -pay - b[3] : pay - b[1]];
  // 1e-6'ya yuvarlama: çizim uzaktayken kayan nokta artığı G-code'u değiştirmesin
  const y = (v) => Math.round(v * 1e6) / 1e6;
  return { konturlar: konturlar.map((c) => ({ pts: c.pts.map(([x, z]) => [y(x + kayma[0]), y(z + kayma[1])]), closed: c.closed })), kayma };
}

// Seçilen giriş noktası: ofsetlenmiş halka, kesim yönüne çevrilip o noktadan başlatılır. Yay girişi eski son işleyici hurda tarafına ekler; düz girişi burada koyarız.
function girisUygula(T, l, giris, { delik, recete, ayar }) {
  const V = l.geometry.vertices, n0 = V.length, es = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), bas = es(V[0], V[n0 - 1]) < 0.01 ? 0 : n0 > 4 && es(V[1], V[n0 - 1]) < 0.01 ? 1 : -1;
  if (bas < 0) return;
  let R = V.slice(bas, n0 - 1).map((p) => p.clone()); const z = R[0].z;
  const saat = R.reduce((t, p, i) => { const q = R[(i + 1) % R.length]; return t + p.x * q.y - q.x * p.y; }, 0) < 0;
  if (saat !== (((ayar.yon ?? 'std') === 'std') !== delik)) R.reverse();
  let n = R.length, e = 0, et = 0, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const a = R[i], b = R[(i + 1) % n], x = b.x - a.x, y = b.y - a.y, t = Math.max(0, Math.min(1, ((giris[0] - a.x) * x + (giris[1] - a.y) * y) / (x * x + y * y || 1))), d = Math.hypot(giris[0] - a.x - x * t, giris[1] - a.y - y * t);
    if (d < bd - 1e-9) { bd = d; e = i; et = t; }
  }
  // Eğri üzerinde yeni nokta açılmaz, en yakın noktadan başlanır: yaylar bozulmasın. İki yayın arasındaki düz kenar (yuvarlak köşeli dikdörtgen) eğri sayılmaz
  const yonu = (i) => { const a = R[(i + n) % n], b = R[(i + 1 + n) % n]; return Math.atan2(b.y - a.y, b.x - a.x); }, don = (i) => Math.abs(Math.atan2(Math.sin(yonu(i) - yonu(i - 1)), Math.cos(yonu(i) - yonu(i - 1)))), egri = (i) => don(i) > 1e-4 && don(i) < 0.27;
  const L = es(R[e], R[(e + 1) % n]); let s;
  if (et * L < 0.05) s = e; else if ((1 - et) * L < 0.05) s = (e + 1) % n; else if (L < 1.5 || (egri(e) && egri(e + 1) && L < 3 * Math.max(es(R[(e + n - 1) % n], R[e]), es(R[(e + 1) % n], R[(e + 2) % n])))) s = et < 0.5 ? e : (e + 1) % n;
  else { const m = R[e].clone(); m.x += (R[(e + 1) % n].x - m.x) * et; m.y += (R[(e + 1) % n].y - m.y) * et; R.splice(e + 1, 0, m); n++; s = e + 1; }
  // Köşe yuvarlağına denk geldiyse sonraki düz kenarın başına geç
  for (let k = s, yol = 0; yol <= 1.7 * recete.kerf; k = (k + 1) % n) { const u = es(R[k], R[(k + 1) % n]); if (u >= 1.5) { s = k; break; } yol += u; }
  R = [...R.slice(s), ...R.slice(0, s)];
  let once = [];
  if (recete.leadin > 0 && recete.girisTur === 'straight') {
    const P = R[0], q = R.find((p) => es(p, P) > 0.001), u = es(P, q), ic = (p) => { let k = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((R[i].y > p[1]) !== (R[j].y > p[1]) && p[0] < ((R[j].x - R[i].x) * (p[1] - R[i].y)) / (R[j].y - R[i].y) + R[i].x) k = !k; return k; };
    const uz = (p) => { let m = Infinity; for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], x = b.x - a.x, y = b.y - a.y, t = Math.max(0, Math.min(1, ((p[0] - a.x) * x + (p[1] - a.y) * y) / (x * x + y * y || 1))); m = Math.min(m, Math.hypot(p[0] - a.x - x * t, p[1] - a.y - y * t)); } return m; };
    ara: for (const o of [1, 0.8, 0.6, 0.4]) for (const y of [1, -1]) { const b = recete.leadin * o, d = [P.x - ((q.y - P.y) / u) * b * y, P.y + ((q.x - P.x) / u) * b * y]; if (b >= 1 && ic(d) === delik && ic([(P.x + d[0]) / 2, (P.y + d[1]) / 2]) === delik && uz(d) > b * 0.6) { once = [new T.Vector3(d[0], d[1], z)]; break ara; } }
  }
  l.geometry.vertices = [...once, ...R, R[0].clone()];
}

// delikler / dislar öğesinde isteğe bağlı: ozel { recete, ayar } bu kontura özel değerler, giris [x, y] çizim konumunda giriş noktası.
// sira: G-code'daki her kesimin kaynağı { tur, sira }
// blok: aynı parçanın kesimleri. Verilirse bir parça bitmeden ötekine geçilmez, bloklar küçükten büyüğe kesilir. sifir: yerlestir()
export function uret({ delikler, dislar, recete, ayar, sifir }) {
  if (!KOSELER[ayar.kose]) throw new MotorHatasi('Sıfır köşesi seçilmedi');
  if (!delikler.length && !dislar.length) throw new MotorHatasi('Kesilecek kapalı kontur yok');
  const alan = {
    scommandscale: String(ayar.sMax), plasmatooloff: 'M3 S0', g0command: 'G0', g1command: 'G1', scommand: 'S', ihsgcode: ayar.prob,
    startgcode: 'G54; Work Coordinates\nG21; mm-mode\nG90; Absolute Positioning\n', endgcode: 'M3 S0',
    plazmaZeroCorner: ayar.kose, plazmaRampLeadin: 'off' /* torç önce kesim yüksekliğine iner, giriş düz yapılır */, plazmaArcFit: 'on', plazmaStartOpt: 'on', plazmaHolesFirst: 'on', plazmaCutDir: ayar.yon ?? 'std',
  };
  const { W, M, hatalar, uyarilar } = kur(alan, { hasSpindle: 'false' });
  const T = M.THREE;
  const y = yerlestir([...delikler, ...dislar], recete, ayar, sifir);
  // İç içe parçada en içteki önce kesilir: delik düştükten sonra içindeki parça kesilemez
  const hepsi = y.konturlar.map((c, i) => {
    const delik = i < delikler.length, sira = delik ? i : i - delikler.length, k = (delik ? delikler : dislar)[sira];
    return { c, tur: delik ? 'delik' : 'dis', sira, d: k.derinlik ?? (delik ? 1 : 0), ozel: k.ozel, blok: k.blok ?? 0, giris: k.giris && [k.giris[0] + y.kayma[0], k.giris[1] + y.kayma[1]] };
  }), sirali = [];
  const hazirlik = M.plazmaQualityPrep; // kesim sırasını eski motor belirler: hangi çizginin kaçıncı kesildiği buradan okunur
  M.plazmaQualityPrep = (...a) => { const g = hazirlik(...a); g.traverse((o) => { if (o.type === 'Line') sirali.push(hepsi[+o.name]); }); return g; };
  const gruplar = [...new Set(hepsi.map((h) => h.blok))].sort((a, b) => a - b).flatMap((blok) => [...new Set(hepsi.filter((h) => h.blok === blok).map((h) => h.d))].sort((a, b) => b - a).map((d) => [blok, d]))
    .flatMap(([blok, d]) => ['delik', 'dis'].flatMap((tur) => {
      // Aynı ayarı paylaşanlar bir grup; özel ayarı ve seçilmiş girişi olmayanlar önce, bugüne kadarki gibi
      const m = new Map([['', []]]);
      for (const h of hepsi) if (h.blok === blok && h.d === d && h.tur === tur) { const k = h.ozel || h.giris ? JSON.stringify([h.ozel ?? 0, !!h.giris]) : ''; if (!m.has(k)) m.set(k, []); m.get(k).push(h); }
      return [...m.values()].map((cs) => ({ tur, op: tur === 'delik' ? 'Plasma: Vector (path inside)' : 'Plasma: Vector (path outside)', cs, recete: cs[0]?.ozel?.recete ?? recete, ayar: cs[0]?.ozel?.ayar ?? ayar, secili: !!cs[0]?.giris }));
    }))
    .filter((g) => g.cs.length);
  const ret = [];

  gruplar.forEach((g, j) => {
    const { recete, ayar } = g, tp = new T.Group();
    g.cs.forEach(({ c }) => {
      const geo = new T.Geometry();
      [...c.pts, c.pts[0]].forEach((p) => geo.vertices.push(new T.Vector3(p[0], p[1], 0)));
      const l = new T.Line(geo, new T.LineBasicMaterial());
      l.userData = { closed: true };
      tp.add(l);
    });
    const u = tp.userData = {
      visible: true, camOperation: g.op, camUnion: 'No', camDirection: 'Climb', camPasses: '1', camLaserPower: '100', camPlungerate: '300',
      camPlasmaIHS: 'Yes', camZClearance: String(ayar.guvenliZ), camPlasmaKerf: String(recete.kerf), camFeedrate: String(recete.hiz),
      camPlasmaZHeight: String(recete.kesimZ), camPlasmaPierceHeight: String(recete.delmeZ), camPlasmaPierceDelay: String(recete.delmeSn),
      camPlasmaLeadinDist: String(recete.leadin), tRampPlunge: 'No', plazmaAuto: true, plazmaJoints: 0,
      plazmaLeadinType: recete.leadin > 0 ? recete.girisTur ?? 'arc' : 'off', plazmaLeadinLen: String(recete.leadin),
      plazmaLeadoutType: ayar.bindirme > 0 ? 'over' : 'off', plazmaLeadoutLen: String(ayar.bindirme),
      plazmaCutDir: ayar.yon ?? 'std', plazmaHoleDia: String(Math.max(6, 2.5 * recete.kalinlik)), plazmaHoleFeed: String(ayar.delikHizi),
    };
    // Kerf ofseti (eski işçi). Sonuç kontur başına bir alt gruptur.
    const sonuc = W.getToolpaths(JSON.parse(JSON.stringify(tp.toJSON())), j, true).userData.inflated;
    g.cs.forEach((h, k) => {
      let n = 0; const { sira } = h;
      sonuc.children[k]?.traverse((o) => { if (o.type === 'Line') { n++; o.name = String(hepsi.indexOf(h)); if (h.giris) girisUygula(W.THREE, o, h.giris, { delik: g.tur === 'delik', recete, ayar }); } });
      if (!n) ret.push({ tur: g.tur, sira });
      else if (n > 1) uyarilar.push('Dar yer: ' + (g.tur === 'delik' ? 'bir delik' : 'bir dış kenar') + ' kerf yüzünden ' + n + ' parçaya bölündü');
    });
    const inf = new T.ObjectLoader().parse(JSON.parse(JSON.stringify(sonuc.toJSON())));
    inf.userData = { toolDia: sonuc.userData.toolDia };
    inf.updateMatrixWorld(true);
    u.inflated = inf;
    M.toolpathsInScene.push(tp);
  });
  if (ret.length) throw new MotorHatasi(ret.length + ' kontur kesim izinden (' + Math.max(...ret.map((r) => (r.tur === 'delik' ? delikler : dislar)[r.sira].ozel?.recete.kerf ?? recete.kerf)) + ' mm) küçük, kesilemez', ret);

  M.toolpathsInScene.forEach((tp, j) => {
    const u = tp.userData;
    alan.plazmaStartOpt = gruplar[j].secili ? 'off' : 'on'; // seçilen giriş noktasını eski motor değiştirmesin
    M.j = j; // eski kod dizini genel değişkenden okur
    u.gcode = M.generateGcode(j, u.inflated, u.camFeedrate, u.camPlungerate, u.camSpindleRpm, u.camLaserPower, 1000, 'M3S' + ayar.sMax, 'M3 S0', u.camZClearance, false, u.camPlasmaIHS, false);
  });
  if (hatalar.length) throw new MotorHatasi('G-code motoru hata verdi: ' + hatalar[0]);
  let gcode = M.prepgcodefile();
  if (hatalar.length) throw new MotorHatasi('G-code motoru hata verdi: ' + hatalar[0]);
  if (ayar.kose !== 'fl') gcode = '; PLAZMA-SIFIR-KOSE: ' + ayar.kose + ' (' + KOSELER[ayar.kose] + ')\n' + gcode;
  // Eski motorun "delik toolpath'i dıştan sonra" uyarısı iç içe parçada yanlış; sırayı kural denetleyicisi ayrıca doğrular
  return { gcode, uyarilar: [...uyarilar].filter((u) => !/Kesim sırası:/.test(u)), kayma: y.kayma, sira: sirali.map((h) => ({ tur: h.tur, sira: h.sira })) };
}
