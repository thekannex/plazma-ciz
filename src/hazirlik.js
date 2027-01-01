// Çizim → G-code: çözümle, engelleri bul, motoru çağır, sonucu denetle. Ekrandan bağımsız.
import { interpret } from './tablet/interp.js';
import { coz, yakinCiftler, kesilmeyenler } from './geo/analiz.js';
import { kutu, icinde, boy, parcaUzak } from './geo/sekil.js';
import { kont } from './belge.js';
import { ozel, silik, sekilEtkin, girisNokta, hurdadaGiris } from './sekilayar.js';
import { ilkKesim, kuralDenetle, kesimYolu } from './geo/kural.js';
import { dogrula } from './recete.js';
import { ayarDogrula } from './ayar.js';

const engel = (mesaj, ogeler = [], ek = {}) => ({ engel: mesaj, konturlar: ogeler.map((o) => o.kontur), ...ek });

const kenarUzak = (p, q) => q.reduce((m, a, i) => Math.min(m, parcaUzak(p, a, q[(i + 1) % q.length])), Infinity);

// Başka parçanın malzemesinden geçen girişler. Her torçlu nokta ya bütün parçaların dışında ya deliğin içinde olmalı.
export function parcayaGirenler(yollar, ogeler) {
  const ks = ogeler.map((o) => o.kontur), kb = ks.map((k) => kutu([k])), h = 100, g = new Map();
  kb.forEach((b, i) => { for (let x = Math.floor(b[0] / h); x <= Math.floor(b[2] / h); x++) for (let y = Math.floor(b[1] / h); y <= Math.floor(b[3] / h); y++) { const k = x + ',' + y; if (!g.has(k)) g.set(k, []); g.get(k).push(i); } });
  const malzeme = (p) => { let n = 0; for (const i of g.get(Math.floor(p[0] / h) + ',' + Math.floor(p[1] / h)) ?? []) { const b = kb[i]; if (p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] && icinde(p, ks[i].pts)) n++; } return n % 2 === 1; };
  return yollar.map((y, i) => (y.some(malzeme) ? i : -1)).filter((i) => i >= 0);
}

// Parçadan parçaya geçerken soğuma beklemesi: torç kapalı, kafa yukarıdayken. blok(i): i. kesim kaçıncı parçanın
export function bekletici(gcode, blok, sn) {
  if (!(sn > 0)) return gcode; const P = interpret(gcode), L = gcode.split('\n'), yer = P.contours.flatMap((k, i) => (i && blok(i) !== blok(i - 1) ? [k.prepStart] : []));
  for (const n of yer.reverse()) L.splice(n, 0, `G4 P${sn}; Soguma beklemesi`); return L.join('\n');
}

// uret: (istek) → Promise<{gcode, uyarilar, kayma}>
// sac: saca yerleştirilmiş iş { halka, dolu, sifir: [x, y], nokta, bekle }. dolu: sacın kesilmiş yerleri. Şekillerde `blok` parça sırasıdır. nokta: sıfır sacın köşesi değil, artığın ilk noktası
export async function hazirla(sekiller, recete, ayar, uret, sac = null) {
  const a = ayarDogrula(ayar); if (a) return engel(a);
  if (!recete) return engel('Önce sac seç');
  const r = dogrula(recete); if (r) return engel('Reçete: ' + r);
  if (ayar.guvenliZ < recete.delmeZ) return engel('Güvenli yükseklik, delme yüksekliğinden az');
  if (sac?.nokta) ayar = { ...ayar, kose: 'fl' };
  const c = coz(sekiller), cizgi = [...c.delikler, ...c.dislar];
  if (c.acik.length) return engel(c.acik.length + ' açık çizgi var. Kapanmadan kesilemez.', c.acik, { acik: true });
  if (c.cakisan.length) return engel('Üst üste binen ya da birbirine değen çizgiler var. Ayır ya da kırp.', c.cakisan);
  if (!cizgi.length) return engel('Çizimde kesilecek parça yok');
  // Şekle özel ayarlar ve seçilmiş giriş noktaları
  const byId = new Map(sekiller.map((q) => [q.id, q]));
  // Silinmiş yollar kesilmez. Delik mi dış kenar mı olduğu bütün çizimden bulunur: dış kenarı silinen delik yine delik ölçüsünde kesilir
  const kesilir = (o) => !silik(byId.get(o.sekilId), o.konturNo), delikler = c.delikler.filter(kesilir), dislar = c.dislar.filter(kesilir), hepsi = [...delikler, ...dislar];
  if (!hepsi.length) return engel('Bütün kesim yolları silinmiş. Kesmek istediğini geri getir.');
  // Malzeme denetimine kesilenler ve onları saranlar girer; silinmiş delik dolu sac sayılır
  const gerekli = new Set(); for (const o of hepsi) for (let q = o; q; q = q.ust) gerekli.add(q);
  const cevre = [...hepsi, ...cizgi.filter((o) => gerekli.has(o) && !kesilir(o))];
  for (const o of hepsi) {
    const z = ozel(byId.get(o.sekilId), o.konturNo, recete.id), e = sekilEtkin(recete, ayar, z.d);
    if (e.hata) return engel('Şekle özel ayar: ' + e.hata, [o]);
    o.recete = e.recete; o.ayar = e.ayar; o.ozel = e.recete !== recete; o.secili = !!z.giris && !z.oto; o.blok = byId.get(o.sekilId).blok;
    o.giris = z.giris ? girisNokta(kont(byId.get(o.sekilId))[o.konturNo].pts, z.giris) : null;
  }
  // İki ayrı parçanın dış kenarları arasında en az bir kerf olmalı
  const enKerf = Math.max(recete.kerf, ...dislar.map((o) => o.recete.kerf)), yakin = new Set([...yakinCiftler(dislar.map((o) => o.kontur), enKerf)].flatMap((k) => k.split(',').map((i) => dislar[i])));
  if (yakin.size) return engel(`Parçalar birbirine çok yakın: arada en az ${enKerf} mm (kerf) olmalı.`, [...yakin]);
  const al = (l) => l.map((o) => ({ ...o.kontur, derinlik: o.derinlik, ...(o.blok === undefined ? {} : { blok: o.blok }), ...(o.ozel ? { ozel: { recete: o.recete, ayar: o.ayar } } : {}), ...(o.giris ? { giris: o.giris } : {}) }));
  let s, P, yollar, kaynak, tasinan = 0;
  for (let deneme = 0; ; deneme++) {
    try { s = await uret({ delikler: al(delikler), dislar: al(dislar), recete, ayar, ...(sac ? { sifir: sac.sifir } : {}) }); } catch (e) {
      return engel(e.mesaj ?? 'G-code üretilemedi: ' + e.message, (e.konturlar ?? []).map((k) => (k.tur === 'delik' ? delikler : dislar)[k.sira]));
    }
    kaynak = s.sira.map((k) => (k.tur === 'delik' ? delikler : dislar)[k.sira]);
    if (sac?.bekle) s.gcode = bekletici(s.gcode, (i) => kaynak[i]?.blok, sac.bekle);
    const kural = kuralDenetle(s.gcode, { recete, ayar, konturSayisi: hepsi.length, ozel: kaynak, sacli: !!sac });
    const bolunen = kural.length && s.uyarilar.filter((u) => /^Dar yer:/.test(u)).length;
    if (bolunen) return engel(`${bolunen} çizgi kerften (${recete.kerf} mm) dar bir yer yüzünden ikiye bölünüyor. Dar yeri genişlet ya da kerfi küçük bir reçete seç.`, [], { kural });
    if (kural.length) return engel('G-code denetimden geçmedi: ' + kural[0], [], { kural });
    P = interpret(s.gcode); const f = ([x, y]) => [x - s.kayma[0], y - s.kayma[1]], n0 = hepsi.length;
    yollar = P.contours.map((k) => kesimYolu(P, k).map(f));
    // Her kesim kendi çizgisini izlemeli: şekle özel hız yanlış çizgiye gitmesin
    const sasan = yollar.findIndex((y, i) => !kaynak[i] || kenarUzak(y[Math.floor(y.length * 0.6)], kaynak[i].kontur.pts) > kaynak[i].recete.kerf);
    if (sasan >= 0 || new Set(kaynak).size !== n0) return engel('G-code denetimden geçmedi: ' + (sasan + 1) + '. kesim kendi çizgisini izlemiyor');
    // Kesimin izi (yarım kerf payıyla) sacın içinde kalmalı
    if (sac) { const T = yollar.map((y, i) => (!y.every((p) => icinde(p, sac.halka)) || [...yakinCiftler([{ pts: sac.halka, closed: true }, { pts: y, closed: false }], kaynak[i].recete.kerf / 2 - 0.08)].length ? i : -1)).filter((i) => i >= 0); if (T.length) return engel(`${T.length} kesim sacın dışına taşıyor. Yeniden yerleştir ya da parçayı içeri al.`, T.map((i) => ({ kontur: { pts: yollar[i], closed: false } }))); }
    if (sac?.dolu?.length) { const D = sac.dolu.map((pts) => ({ pts, closed: true, b: kutu([{ pts }]) })), T = yollar.flatMap((y, i) => { const b = kutu([{ pts: y }]), r = kaynak[i].recete.kerf / 2 - 0.08, l = D.filter((q) => q.b[0] <= b[2] + r && q.b[2] >= b[0] - r && q.b[1] <= b[3] + r && q.b[3] >= b[1] - r); return l.length && (l.some((q) => icinde(y[0], q.pts)) || [...yakinCiftler([...l, { pts: y, closed: false }], r)].some((c) => c.endsWith(',' + l.length))) ? [i] : []; }); if (T.length) return engel(`${T.length} kesim sacın daha önce kesilmiş yerine giriyor. Yeniden yerleştir.`, T.map((i) => ({ kontur: { pts: yollar[i], closed: false } }))); }
    // Torcun ortası her çizgiden yarım kerf uzakta kalmalı (0,08 mm: yay ve çokgen yaklaştırma payı)
    const degen = new Set(), c0 = cevre.length;
    for (const kerf of new Set(kaynak.map((o) => o.recete.kerf))) for (const q of yakinCiftler([...cevre.map((o) => o.kontur), ...yollar.map((pts) => ({ pts, closed: false }))], kerf / 2 - 0.08)) { const [i, j] = q.split(',').map(Number); if (i < c0 && j >= c0 && kaynak[j - c0].recete.kerf === kerf) degen.add(j - c0); }
    const giren = [...new Set([...degen, ...parcayaGirenler(yollar, cevre)])];
    if (!giren.length) break;
    // Giriş hurdada olmalı: kendiliğinden konmuş giriş komşu parçaya giriyorsa hurdada başka yer aranır
    let bulunan = 0;
    if (!deneme) for (const i of giren) { const o = kaynak[i]; if (o.secili || !(o.recete.leadin > 0)) continue; const y = hurdadaGiris(cevre, cevre.indexOf(o), o.recete); if (y) { o.giris = y.p; bulunan++; } }
    if (bulunan) { tasinan = bulunan; continue; }
    const secili = giren.filter((i) => kaynak[i].secili).length;
    return engel(secili ? `Seçtiğin giriş noktası hurdada kalmıyor, bir parçanın kenarını yiyor (${secili} şekil). Yerini değiştir ya da girişi kısalt.` : `${giren.length} kesimin izi bir parçanın kenarını yiyor. Parçaları ayır ya da reçetede girişi kısalt.`, giren.map((i) => ({ kontur: { pts: yollar[i], closed: false } })));
  }
  const oge = (delik) => (o) => ({ kontur: o.kontur, delik, kerf: o.recete.kerf }), kesilmeyen = kesilmeyenler([...delikler.map(oge(true)), ...dislar.map(oge(false))], yollar, recete.kerf);
  if (kesilmeyen.length) s.uyarilar.push(`Kerften (${recete.kerf} mm) dar yer var: kırmızı görünen ${kesilmeyen.length} bölüm KESİLMEYECEK.`);
  const dolu = dislar.filter((o) => o.ust && !kesilir(o.ust)).length;
  if (dolu) s.uyarilar.push(`${dolu} parçanın çevresindeki deliğin yolu silinmiş: girişi dıştaki parçada iz bırakır.`);
  const kesimler = P.contours.map((k, i) => {
    const o = kaynak[i], y = yollar[i], p = y[0], kenarda = kenarUzak(p, o.kontur.pts) < o.recete.kerf / 2 + 0.3;
    // giriş: ilk kesim satırı
    const n = kesimYolu(P, { torchOnLine: k.torchOnLine, torchOffLine: ilkKesim(P, k) + 1 }).length, giris = o.recete.leadin > 0 && !kenarda ? n : 0;
    return { yol: y, giris, temas: y[giris ? giris - 1 : 0], delik: s.sira[i].tur === 'delik', p, sekilId: o.sekilId, konturNo: o.konturNo, ozel: o.ozel || o.secili, secili: o.secili, girissiz: o.recete.leadin > 0 && kenarda };
  });
  const dar = kesimler.filter((k) => k.girissiz && k.secili).length;
  if (dar) s.uyarilar.push(`${dar} şekilde seçtiğin yere giriş sığmadı, torç kesim çizgisinin üstünde delecek. Giriş noktasını kaydır ya da girişi kısalt.`);
  const uzunluk = yollar.reduce((t, y) => t + boy({ pts: y }), 0);
  const saniye = yollar.reduce((t, y, i) => t + (boy({ pts: y }) / (P.lines[ilkKesim(P, P.contours[i])].feed || recete.hiz)) * 60 + kaynak[i].recete.delmeSn + (sac?.bekle && i && kaynak[i].blok !== kaynak[i - 1].blok ? sac.bekle : 0), 0);
  return { gcode: s.gcode, uyarilar: s.uyarilar, kayma: s.kayma, kesimler, kesilmeyen, tasinan, parca: sac ? new Set(hepsi.map((o) => o.blok)).size : dislar.length, uzunluk, saniye, recete };
}
