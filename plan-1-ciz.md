# 1. adım: Çiz + DXF + G-code, iş planı

> **Uygulayan için:** ZORUNLU ALT BECERİ: superpowers:subagent-driven-development ya da superpowers:executing-plans. Adımlar `- [ ]` ile izlenir.

**Amaç:** Mac mouse pad'inden rahat çizim yapan, DXF/SVG açan ve tek düğmeyle bugünkü programın aynısı G-code üretip dosyaya yazan masaüstü programı; ekranı 2. adımdaki makine kısmına hazırdır.

**Mimari:** Electron. Ekran ve geometri `src/` altında saf ES modülleri (Node'da test edilir). G-code'u bugünkü CAM'in **değiştirilmemiş** dosyaları üretir: `motor/` içine kopyalanır, bir `worker_threads` işçisinde `vm` ile, sahte `$`/`document`/`localStorage` arkasında çalışır. Bu yol 29 Aralık'ta denendi: 4 konturlu flanş 21 ms, lead-in, rampa, yay ve bindirme doğru.

**Teknoloji:** Electron 23.3.13 (bugünkü programla aynı), electron-builder, `node --test`, opentype.js (yazı). Paketleyici ve arayüz çatısı yok.

**Tasarım:** [tasarim.md](tasarim.md)

## Her görev için geçerli kurallar

- Firmware'e dokunulmaz. `openbuilds-control` yalnızca okunur; `motor/` içindeki kopyalar elle düzenlenmez.
- Torç kapatma `M3 S0`; `M5` hiçbir çıktıda geçmez.
- Bu adımda program makineye bağlanmaz, iş başlatmaz; G-code'u dosyaya yazar.
- İnternetsiz çalışır. Arayüz metinleri Türkçe ve kısadır. Hiçbir iş sağ tık ya da orta tuş istemez.
- Commit yalnızca kullanıcı isteyince; bu yüzden adımlarda commit yok. Her görev `npm test` yeşilken biter.
- Mac (arm64) ve Windows (x64).

## Gözden kaçmaması gerekenler

1. **Kerften küçük delik.** Eski motor bunu uyarısız atlıyor (1,2 mm delikte ölçüldü). Beklenen: G-code verilmez, delik kırmızı gösterilir. → Görev 1
2. **Motor içinde yutulan hata.** Eski dosyalar hata olunca sessizce ham G-code'a düşüyor. Beklenen: üretim durur, neden yazılır. → Görev 1
3. **Çizim sıfırdan uzakta ya da eksi tarafta.** Beklenen: parça sıfır köşesinin doğru çeyreğine, kenar payıyla taşınır; lead-in sac dışına çıkmaz. → Görev 1
4. **DXF'te birim yok ya da inç.** Beklenen: ölçü açılışta gösterilir, "inç olarak aç" tek tık. → Görev 4
5. **Kaydedilmemiş çizimle kapatma, bozuk kayıt.** Beklenen: çizim geri gelir; bozuk kayıt silinmez, yanına `.bozuk` adıyla alınır. → Görev 6

## Dosyalar

| Dosya | Görevi |
|---|---|
| `motor/legacy/**`, `motor/OZET.json` | Eski dosyaların kopyası ve sha256 listesi |
| `motor/kopyala.js` | Kopyayı ve özeti yeniler |
| `motor/uret.js`, `motor/isci.js` | Sahte ortam + G-code üretimi; iş parçacığı sarmalayıcısı |
| `src/geo/sekil.js` | Şekil türleri → konturlar |
| `src/geo/analiz.js` | Delik/dış ayrımı, açık ve çakışan kontur, boşluk kapatma |
| `src/geo/duzenle.js` | Kırpma, köşe yuvarlama, çevirme, aynalama |
| `src/geo/yazi.js` | Yazı → kontur |
| `src/ice/dxf.js`, `src/ice/svg.js` | Dosya açma |
| `src/recete.js`, `src/ayar.js` | Malzeme reçeteleri, makine ayarları, doğrulama |
| `src/ui/tuval.js`, `araclar.js`, `yakala.js`, `panel.js`, `hazirla.js` | Ekran |
| `ana.js`, `onyukleme.js`, `index.html` | Electron kabuğu |
| `test/**` | Testler; `test/freecad/` bağımsız doğrulama |

Ortak tipler: `Nokta = [x, y]` (mm). `Kontur = { pts: Nokta[], closed: boolean }`; kapalı konturda ilk nokta sonda **tekrarlanmaz**.

---

### Görev 1: Motor

**Dosyalar:** `package.json`, `motor/*`, `test/motor.test.js`

**Üretir:**
- `uret({ delikler: Kontur[], dislar: Kontur[], recete, ayar }) → { gcode, uyarilar: string[], kayma: [dx, dy] }` (`kayma`: çizim → makine konumu; önizleme bununla çizimin üstüne oturur); hata: `MotorHatasi { mesaj, konturlar: {tur:'delik'|'dis', sira:number}[] }`
- `recete = { id, ad, kalinlik, kerf, hiz, delmeZ, delmeSn, kesimZ, leadin, amper, hava, not }`
- `ayar = { kose:'fl'|'fr'|'bl'|'br', guvenliZ:10, prob:string, bindirme:1, delikHizi:60, sMax:1000 }`
- `yerlestir(konturlar, recete, ayar) → { konturlar, kayma }` (Görev 2 de bunu kullanır)
- `uretIscide(istek) → Promise` (aynı sonuç, ayrı iş parçacığında)

- [ ] **1.** `kopyala.js`: `openbuilds-control/cam` içinden şunları aynı alt yollarla kopyalar ve özetler: `lib/threejs/three.min.js`, `lib/clipperjs/clipper_unminified.js`, `workers/toolpath/worker/toolpathworker.js`, `js/plazma-geom.js`, `js/advanced-cam-gcode.js`, `js/plazma-leadio.js`, `js/plazma-material.js`, `js/plazma-joints.js`, `js/plazma-ramp.js`, `js/plazma-arcs.js`, `js/plazma-quality.js`. `js/` dosyaları bu sırayla yüklenir (sarmalama sırası eski `index.html` ile aynıdır).
- [ ] **2.** Testleri yaz, kırmızı olduğunu gör (`npm test`):

```js
// flans: dış Ø200, iç Ø80, iki Ø18; merkez 150,150. recete: kalinlik 4, kerf 1.4, hız 2500, delmeZ 3.8, delmeSn 1, kesimZ 1.5, leadin 3
test('özetler değişmemiş')            // OZET.json ile dosyalar; kaynak klasör varsa onunla da aynı
test('flanş: 4 delme, delikler önce') // 4 'Tool On'; son blok dış kontur; M5 yok; her 'Tool On'dan sonra 'M3 S0'
test('Ø1.2 delik reddedilir')         // MotorHatasi, konturlar = [{tur:'delik', sira:0}]
test('eski işleyici hata verirse üretim durur')   // plazmaArcFit bozulunca MotorHatasi
test('fr köşesi')                     // başlık '; PLAZMA-SIFIR-KOSE: fr (sag on)'; bütün X <= 0, bütün Y >= 0
test('uzaktaki ve eksi çizim aynı G-code')        // (0,0), (5000,-900) kaydırılmış girdiler birebir aynı çıktı
test('dört köşede de lead-in sınır içinde')       // leadin 3 ve 10
test('küçük delik %60 hız')           // Ø8 delik: F1500
```

- [ ] **3.** `uret.js`. Kararlar:
  - İki `vm` ortamı: ofset işçisi (`window` ve `document` **tanımsız**) ve ana CAM (`window = global`). Dosya yüklenemezse `MotorHatasi`.
  - Toolpath `userData`: eski `DEFAULT_TP` + `camUnion:'No'`, `camDirection:'Climb'`, `camPlungerate:'300'`, `camPlasmaIHS:'Yes'`, `camLaserPower:'100'`, `plazmaAuto:true`, `plazmaLeadinType:'arc'`, `plazmaLeadoutType:'over'`, `plazmaCutDir:'std'`. Küçük delik sınırı `max(6, 2.5 × kalinlik)`. Mikro bağlantı 0.
  - Eski dosyaların `console.error` ve `Metro.toast` çağrıları toplanır: `console.error` → `MotorHatasi`, toast → `uyarilar`.
  - Ofsetten sonra her kontur `k` için `inflated.children[k]` içindeki `Line` sayısına bakılır: 0 → o kontur reddedilir; 1'den çok → uyarı ("dar yer, kontur bölündü").
  - Yerleşim: bütün konturların kutusu, sıfır köşesinden `max(10, 2 × leadin + 2 + kerf)` mm içeri taşınır.
  - Başlık ve bitiş eski `prepgcodefile` ile üretilir; `fl` dışındaki köşede `PLAZMA-SIFIR-KOSE` satırı en başa eklenir. Köşe adları: `sol on`, `sag on`, `sol arka`, `sag arka`.
- [ ] **4.** `isci.js`; 200 konturlu iş çalışırken ana iş parçacığının 100 ms'den uzun durmadığını test et. `npm test` yeşil.

### Görev 2: FreeCAD ile bağımsız doğrulama

**Dosyalar:** `test/freecad/yol.py`, `test/freecad/karsilastir.py`, `test/freecad.test.js`, `src/geo/kural.js`, `test/kural.test.js`

FreeCAD 26.3.0 bu Mac'te kurulu; `Contents/Resources/bin/freecadcmd` ile penceresiz çalışır (iki parça 1,5 sn). Yalnızca geliştirirken gerekir, kullanıcıya dağıtılmaz. Bulunamazsa test **atlandı** der, geçti demez.

**Üretir:** `kuralDenetle(gcode, { recete, ayar, konturSayisi }) → string[]` (boş = temiz). Program içinde de her üretimden sonra çalışır; boş değilse G-code verilmez.

- [ ] **1.** `yol.py`: aynı konturları gerçek çember ve doğrularla kurar, `Path.Area` ile kerf/2 öteler, `Path.fromShapes(...).toGCode()` ile FreeCAD G-code'unu yazar.
- [ ] **2.** `karsilastir.py`: iki G-code'u ayrı ayrı çözer. Bizim yolda giriş ve bindirme **etiketten değil, yolun kapandığı noktadan** ayrılır (düz girişte etiket yok). Ölçülenler: bizim → FreeCAD ve FreeCAD → bizim en büyük uzaklık, kontur sayısı, delme noktasının hurda tarafında oluşu.
- [ ] **3.** Örnekler: flanş; 120×80 ve 4 delikli plaka; Ø4 ve Ø8 delikli plaka; slotlu L köşebent; delik içinde ada; yan yana 3 parça; 1 mm çentikli plaka; `partslib/DXF/ANIMALS/FISH.dxf`. `fl` ve `fr` köşesi, 4 mm ve 10 mm reçete. Sınır her iki yönde **0,05 mm**, örnekleme 0,02 mm. Aşan örnekte sınır gevşetilmez, nedeni bulunur.
- [ ] **4.** Denetimin kendisi sınanır: 0,2 mm kaydırılmış kenar, ters çevrilmiş yay, silinmiş delik ve yanlış tarafa ötelenmiş kontur **yakalanmalı**.
- [ ] **5.** `kural.js` (FreeCAD'in üretmediği plazma kısmı); tabletin `gcode/interp.js` dosyasıyla çözer. Kurallar: her konturda sıra prob → delme yüksekliği → `M3 S` → `G4` → kesim → `M3 S0`; torç açıkken `G0` yok; torç kapalıyken sıfırdan büyük `S` yok; `M5` yok; kesim Z'si ve hız reçetedeki değer (küçük delikte %60); delikler dıştan önce; dosya torç kapalı biter. Her kural için bozulmuş bir dosyayla test.

### Görev 3: Şekiller ve çözümleme

**Dosyalar:** `src/geo/sekil.js`, `src/geo/analiz.js`, `test/geo.test.js`. Örnekteki (`cizim-denemesi.html`) hesaplar test yazılarak taşınır.

**Üretir:**
- `konturlar(sekil) → Kontur[]`, `tasi(sekil,dx,dy) → sekil`, `kutu(konturlar) → [x0,y0,x1,y1]`. Türler: `path, rect, circle, slot, arc, text, import, flans, plaka, berkitme, kosebent`. Yay hatası en çok 0,02 mm.
- `coz(sekiller) → { delikler, dislar, acik, cakisan, sira }`; her öğe `{ kontur, sekilId, konturNo }`
- `bosluklariKapat(sekiller, tol=1) → { sekiller, sayi }`

- [ ] **1.** Testler: Ø100 çemberin kiriş hatası ≤ 0,02; iç içe 3 kontur → dış, delik, dış; kesişen iki dikdörtgen `cakisan`'da; kendini kesen sekiz de; üst üste iki aynı çember `cakisan`'da; 0,8 mm boşluk kapanır, 1,2 mm kapanmaz; `coz` ayrımı `PlazmaGeom.depths` ile Görev 2'nin bütün örneklerinde aynı.
- [ ] **2.** Uygula, `npm test` yeşil.

### Görev 4: DXF ve SVG

**Dosyalar:** `src/ice/dxf.js`, `src/ice/svg.js`, `test/ice.test.js`, `test/ornek/*`

**Üretir:** `dxfOku(metin, {birim?}) → { konturlar, birim:'mm'|'inch'|'yok', atlanan:{[tur]:sayi} }`; `svgOku(metin) →` aynı biçim.

- [ ] **1.** DXF testleri: örnekteki türler (LINE, ARC, CIRCLE, ELLIPSE, LWPOLYLINE, POLYLINE, SPLINE, ters extrusion); INSERT'te taşıma, çevirme, ölçek, aynalama, satır-sütun dizisi ve iç içe blok; kendini çağıran blok sonsuza girmez; `$INSUNITS` 0 → `'yok'`, 1 → ×25,4; `birim:'inch'` zorlaması; ondalık virgüllü ve ikili (binary) dosyada anlaşılır hata; atlanan türler sayılır.
- [ ] **2.** SVG testleri: path (M L H V C S Q T A Z), rect, circle, ellipse, polygon, polyline, iç içe `transform`; `width="100mm"` ve `viewBox` ile gerçek ölçü; birimsizde 96 dpi; Y ekseni yukarı çevrilir. XML ayrıştırma `DOMParser`; Node testinde `linkedom` (yalnızca geliştirme bağımlılığı).
- [ ] **3.** Uygula; `cam/partslib/DXF` içindeki bütün dosyalar hatasız açılmalı.

### Görev 5: Düzenleme ve yazı

**Dosyalar:** `src/geo/duzenle.js`, `src/geo/yazi.js`, `varlik/DejaVuSans-Bold.ttf`, `test/duzenle.test.js`

**Üretir:** `kirp(sekiller, nokta) → sekiller` (tıklanan parçayı en yakın iki kesişim arasında siler), `yuvarla(kontur, koseNo, r) → Kontur`, `cevir(sekil, derece, merkez)`, `aynala(sekil, 'x'|'y', merkez)`, `yaziKonturu(metin, yukseklik) → Kontur[]`.

- [ ] **1.** Testler: çemberi kesen çizginin içeride kalan kısmı kırpılınca iki parça kalır; kesişimi olmayan şekle kırpma hepsini siler; 90° köşede r=10 yuvarlama kenarlara teğet (±0,01) ve kenara sığmayan r reddedilir; 37° ve −37° çevirme başa döner (±1e-6); `yaziKonturu('ĞÜŞİÖÇ ığüşöç', 50)` bütün harfleri verir, büyük harf yüksekliği 50 ± 0,5.
- [ ] **2.** Uygula. Yazı tipi npm'deki `dejavu-fonts-ttf` paketinden (serbest lisans) `varlik/`a kopyalanır. Parametreli şekil (flanş vb.) kırpılınca ya da köşesi yuvarlanınca `path` olur; çevirmede `aci` alanıyla ölçüleri düzenlenebilir kalır.

### Görev 6: Program ve çizim ekranı

**Dosyalar:** `ana.js`, `onyukleme.js`, `index.html`, `src/ui/tuval.js|araclar.js|yakala.js|panel.js`, `test/e2e.js`

**Üretir:** `belge = { surum:1, sekiller, receteId }`; olaylar `belge-degisti`, `secim-degisti`. Köprü: `window.pk = { uret, kaydet, ac, otomatikKayit }`.

- [ ] **1.** Yerleşim `tasarim.md` "Tek ekran" bölümüne uyar: üst, sol, orta (masa), sağ. Alt şeridin yeri ayrılır, 2. adıma kadar gizlidir. Kabuk: sayfa `app://` protokolünden yüklenir (`file://` modül ve depo sorunları için), `contextIsolation` açık, `nodeIntegration` kapalı, tek pencere, ikinci açılış var olanı öne getirir. Proje dosyası `.plazma` (JSON). Otomatik kayıt `userData/son.plazma`, önce geçici dosyaya yazılıp adı değiştirilir.
- [ ] **2.** Örnekteki davranış aynen: iki parmak kaydırma, imleçte kıstırma, tıkla-götür-tıkla, yazarak ölçü (`120` Tab `80` Enter), yakalama, hazır parçalar, geri al, ⌘D, ok tuşları. Kısayollar `V L D C K` + yeni: `A` yay (üç nokta), `T` yazı, `X` kırp, `R` köşe yuvarla; seçilide çevirme tutamağı (15° adım, Shift serbest). Windows'ta ⌘ yerine Ctrl.
- [ ] **3.** `test/e2e.js` gerçek pencerede fare, tekerlek ve klavye olaylarıyla dener: 120×80 dikdörtgen; kaydırma ve kıstırmada imlecin altındaki noktanın 1 px içinde kalması; çiz → kırp → geri al; DXF sürükle-bırak; birimsiz DXF'te ölçü + "inç olarak aç"; kapat-aç sonrası çizim yerinde; bozuk `son.plazma` → boş çizim, dosya `son.plazma.bozuk`; 5.000 parçalı DXF'te kaydırma karesi ≤ 33 ms.

### Görev 7: Kesime hazırla

**Dosyalar:** `src/recete.js`, `src/ayar.js`, `src/ui/hazirla.js`, `test/recete.test.js`, `test/e2e.js` (ek)

- [ ] **1.** Reçeteler `plazma-material.js` içindeki `DEFAULTS`'tan aynen gelir; düzenlenir, eklenir, `userData/receteler.json`'da durur. `dogrula(recete) → string|null`: ad boş olamaz; kerf 0,3–5; hız 100–15000; delmeZ ≥ kesimZ > 0; delmeSn 0–10; leadin 0–20. Test: 14 hazır reçete geçer, her sınırın dışı reddedilir.
- [ ] **2.** Makine ayarları: `kose`, `guvenliZ`, `prob`. Prob varsayılanı `G91`, `G38.2 Z-50 F60`, `G90`, `G10 L20 P1 Z-2` (dört satır). **İlk açılışta sıfır köşesi sorulur**, varsayılan seçilmez.
- [ ] **3.** "Kesime hazırla": sac seç → çözümle → açık/çakışan varsa kırmızı göster, "1 mm'ye kadar boşlukları kapat" öner, G-code verme. Temizse motoru çağır, takım yolunu gerçek G-code'dan çiz (lead-in ve sıra numaralarıyla); kesim boyu, delme sayısı, reçete değerleri ve kerf görünür.
- [ ] **4.** "G-code'u kaydet" (`<proje>.gcode`). `kuralDenetle` boş dönmezse kaydedilmez, neden yazılır. Çizim, reçete ya da ayar değişirse hazırlanan G-code geçersiz olur ve düğme kapanır.
- [ ] **5.** e2e: flanş → hazırla → kaydedilen dosya `uret` çıktısıyla aynı ve FreeCAD karşılaştırmasından geçer; açık konturda düğme kapalı; hazırladıktan sonra ölçü değişince düğme kapanır.

### Görev 8: Paket ve deneme

- [ ] **1.** electron-builder: `PlazmaCiz-mac-arm64.dmg`, `PlazmaCiz-win-x64.exe` (kurulumsuz). `test/` pakete girmez. Mac paketi açılıp `test/e2e.js` paketlenmiş programa karşı çalıştırılır. Windows paketi burada açılamaz; bu açıkça söylenir.
- [ ] **2.** Kaydedilen flanş bugünkü programda açılır; kesim öncesi kontrol hata ve uyarı vermez. Makine bağlı değildir.
- [ ] **3.** Kullanıcı kendi DXF'i ve kendi çizimiyle dener. İlk gerçek kesim ayrı onayla: kullanıcı makine başında, acil stop elinin altında, önce plazma kaynağı kapalı.
- [ ] **4.** `cnc_control/devir/DURUM.md` ve `cnc_control/CLAUDE.md` klasör tablosu güncellenir.

## Bu adımda olmayanlar

Makine bağlantısı, jog ve kesim (2. adım); yerleştirme ve artık rafı (3. adım); mikro bağlantı; harf içi düşmesin diye köprü (şablon yazı).
