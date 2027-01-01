# SDD ledger — plan: plan-1-ciz.md
- Ruling: dal/commit yok — klasör git deposu değil, kullanıcı commit istemiyor — geri dönüş için defter ve testler var
- Ruling: npm kurulumları Node 26 ile yapıldı, Electron açılımı eksikse ditto ile tamamlanır — bilinen sorun — maliyet yok
Görev 1: tamam (npm test 9/9). Motor hatası denetimi 4 eski işleyicide bozularak sınandı.
- Ruling: `coz` çıktısında `sira` yok, `derinlik` ve `ust` var — sıra numaraları gerçek G-code'dan çizilecek (plan G7.3) — maliyet yok
- Ruling: DXF'te kapalı/donmuş katman ve kâğıt alanı alınmaz, sayısı gösterilir — CAD'de görünmeyen çizgi kesilmesin — görünmeyen katmanda parça varsa kullanıcı uyarıyı görür
- Ruling: birbirine/kendine değen kontur da "çakışan" sayılır (kenar kenara iki parça dahil) — kerf iki parçayı da bozar — ortak kenarla kesmek isteyen önce ayırmalı
- Ruling: iç içe parçada (delik içindeki parça) en içteki önce kesilir; uret() konturdaki `derinlik` ile gruplar — eski sıra (bütün delikler, sonra bütün dışlar) deliği önce düşürüp içindeki parçayı oynatır — yok
Görev 2: tamam. FreeCAD 16 karşılaştırma, en kötü 0,0397 mm; 4 bozukluk yakalandı. Görev 3, 4: tamam.
Görev 5: tamam (39/39).
- Ruling: yazı harfleri Clipper ile birleştirilir — Ç, Ş gibi harflerde kuyruk ayrı kontur, çakışan sayılırdı — yok
- Ruling: ana süreç ana.cjs/onyukleme.cjs (plan: .js) — Electron 23 ana süreçte ESM açmaz — yok
- Ruling: paket asar'sız — iş parçacığı ve ESM asar içinden güvenilir açılmaz — dosyalar paket içinde görünür
- Ruling: e2e Electron içinden değil, dışarıdan CDP ile (node test/e2e.js [program]) — aynı deneme paketlenmiş programda da koşar — üründe PLAZMA_DENEME_KLASOR ortam değişkeni var
- Ruling: giriş yolu başka parçanın içinden geçerse ya da iki parça kerften yakınsa G-code verilmez — eski motor yalnız kendi konturuna bakıyor — sık dizilmiş parçada aralık açmak gerekir
Görev 6 ve 7: tamam (birim 46/46, pencere 21/21, FreeCAD farkı 0,0197 mm).
- Ruling: 300'den çok şekilde durgun çizim resim olarak taşınır — 5.000 parçada kare 67-83 ms idi, 16,7 ms oldu — yakınlaştırırken 0,1 sn kadar bulanık
- Ruling: G-code hazır olunca seçim kalkar — seçim mavisi delik mavisiyle karışıyordu — yeniden seçmek gerekir

Görev 8: tamam. Bağımsız inceleme yapıldı (2 kritik, 8 önemli).
Final: düzeltildi, her biri önce düşen testle: yarım yazma, prob metni, kerf izinin komşuyu yemesi, kısa giriş, dar kanal, başlangıç hatasında çizimin silinmesi, sürüklerken Esc/Sil, yanlış sıra uyarısı, yarım DXF, kapanış kaydı. Ek: ölçü alanından sonra odak ve tıklama kaybı, menüden geri al, gizli ayarların sınırı, görünmez DXF öğesi, mil/dm birimi, dar boğaz mesajı. Birim 56/56, pencere 27/27.
- Ruling: kerften dar bölüm engel değil, kırmızı uyarı — çizimdeki küçük ayrıntı bütün işi durdurmasın — uyarı okunmazsa o bölüm kesilmemiş çıkar
- Ruling: prob satırları yalnız dar bir kalıba uyar — X/Y ya da başka sıfıra dokunan satır bütün kesimi kaydırır — alışılmadık bir prob makrosu reddedilebilir
- Ruling: giriş 0 ya da en az kerf; delme süresi en az 0,1 sn; kesim yüksekliği en az 0,5 mm — yok
Final: minor (ertelendi): 5.000 parçada hazırlama yaklaşık 10 sn, bunun 2 sn'sinde ekran donar
Final: minor (ertelendi): masa boyu sınırı yok, masadan büyük iş uyarısız geçer (2. adımda makine bağlanınca)

Arayüz 0.2.0: tanıdık CAD düzeni (kullanıcı isteği). Pencere 31/31, birim 56/56.
- Ruling: R dikdörtgen, F köşe yuvarla (D de dikdörtgen kalır) — öteki programlarla aynı — eski F (sığdır) artık Cmd/Ctrl+0
- Ruling: daire, flanş ve kanal oranını koruyarak boyutlanır — delik yumurta olmasın — oval isteyen çizemez

Plan 2, sürüm 0.3.0: üç adım (1 Çizim, 2 Kesim, 3 Makine). Yalnız sahte kartla denendi: birim 104/104, pencere 45/45.
- Ruling: kesim ayarları çizimle birlikte saklanır, reçeteye "Kalıcı yap" ile yazılır; sac değişince sıfırlanır — deneme değeri reçeteyi bozmasın — yok
- Ruling: 2. ve 3. adımda çizim değişmez, araç seçilince 1. adıma dönülür — makine başında yanlışlıkla çizim bozulmasın — yok
- Ruling: tablet modülleri değiştirilmeden kopyalanır (`src/makine/kopyala.js`, OZET.json); farklar `baglanti.js` ve `makine.js`'te — tablet değişince test düşer — yeniden kopyalamak gerekir
- Ruling: DUR basar basmaz gider; kart durduğunu bildirene kadar "bekliyor" sayılır ve yeniden gönderilir (`#dogrula`) — donmuş hat ve delme beklemesinde (kart Idle der) iş sürüyordu — en çok 0,1 sn sonra düğmeler açılır
- Ruling: Ayrıl/kapat yalnız bu programın jog ve home'unu durdurur, başka cihazın kesimine dokunmaz — '!' torcu yanık bırakırdı — yok
- Ruling: alarmdan sonra Home şartı kapatıp açınca da sürer — yok
- Ruling: her kesim anlık hız %100 ile başlar — öncekinden kalan hız taşınıyordu — yok
- Ruling: artı kafa ofseti reddedilir — torç saca değer — artı ofset isteyen kafa kullanılamaz
Bağımsız inceleme (10 bulgu): hepsi düzeltildi, 9'unun testi var; kesimde kayıt penceresinin engellenmesi pencere testinde.
Yapılmadı: sac açısı ölçümü. Gerçek kartta ölçülmedi: delme beklemesinde kartın ne bildirdiği.

Sürüm 0.3.1 (29 Aralık 2026): sürüm numarası pencere başlığında ve alt çubuğun sağında. Kaynak: `package.json` (tek yer). Paketteki pencere testi 46/46. "jog: basılı tut" pencere testi bir kez "erken durdu" ile düştü, sonraki 5 çalıştırmada geçti; neden kesinleşmedi. Olası: kart durumu 500 ms gecikince jog kendini durdurur (güvenli yön). Yeniden düşerse hata iletisi gecikmeyi yazar.

Sürüm 0.3.2 (29 Aralık 2026): jog paneli bağlanmadan da görünür (pasif), G-code gerekmez. Alt çubukta ızgara boyutu (Otomatik, 0,5–500 mm; `localStorage.izgara`). Düzeltme: panel düğmesine basınca eski düğmenin `blur` olayı paneli yeniliyor, tık kayboluyordu. Birim 104/104, paketteki pencere testi 48/48.

Sürüm 0.4.0 (29 Aralık 2026): makine ekranı. Tablanın köşesini sıfır yapma, sac açısı, makrolar, makinedeki dosyalar, alarm kartı, ayrı XY/Z jog hızı. Yalnız sahte kart: birim 132/132, pencere 56/56 (kaynakta 5, pakette 3 kez üst üste).
- Ruling: köşe ve kenar noktası Home ister — konum güvenilir olsun — yok
- Ruling: sıfır ya da köşe değişince açı "eski" sayılır, kesim kapanır; "Açısız devam" açıyı siler — yanlış açıyla kesmesin — yeniden ölçmek gerekir
- Ruling: torç açan makro `M3 S0` ile bitmeli; tek başına S1000 de torç açar sayılır; makro dosya çalıştıramaz — torç açık kalmasın — yok
- Ruling: torç makrosu DUR, hata, donma ve kopmada 0x18 ile kesilir; pencere odağı gidince kesilmez — yarıda kalan makro torcu yanık bırakır — yok
- Ruling: yarım kesim hep başladığı açıyla sürer, açı değiştiyse sorar — kalan parça kaymasın — sac oynadıysa kesim bırakılmalı
- Ruling: `$HZ` makrosu Home sayılmaz; G55–G59 kullanan dosya kesilmez; dosya listesi 20 sn beklenir (gerçek kartta 6 sn sürüyor)
Bağımsız inceleme (11 bulgu): hepsi düzeltildi, hepsinin testi var.
"Jog basılı tut" testinin ara sıra düşmesi: neden bulundu. Bilgisayarın gerçek imleci test penceresinin üstünden geçince düğmeden çıkmış sayılıyordu; program doğru davranıyor. Test pencereleri artık ekran dışında açılıyor. Aynı arada iki bölümün aynı kapıyı seçmesi de düzeltildi.

Sürüm 0.4.1 (29 Aralık 2026): rampalı giriş kapatıldı (kullanıcı isteği).
- Ruling: sıra delme → olduğu yerde kesim yüksekliğine iniş (F300) → düz giriş → kesim. Eski program girişte alçalıyordu (cüruf tepesine değmesin diye); kullanıcı bunu istemiyor — ayar olarak da konmadı — torç ucu cürufa değerse delme beklemesi/yüksekliği ayarlanır
- Kural denetimi torç ilerlerken alçalan G-code'u reddeder. Süre, giriş rengi ve karttaki dosyanın hızı artık dik inişi kesim hızı sanmaz.
- "DUR: boşta torcu kapatır" testi bir kez düştü (Home komutu reddedildi), 9 tekrarda yinelenmedi, nedeni kesin bulunmadı; test artık Home izninin açılmasını da bekler.

Sürüm 0.4.2 (29 Aralık 2026): tablette olup burada olmayanlar + ayrı Z adımı. Yalnız sahte kart: birim 144/144, paketteki pencere testi 64/64.
- Z adımı kutusu Z▲ ile Z▼ arasında: 0,1–0,9 / 1–9 / 10–100 mm, −/+ ya da listeden; `localStorage.jogBoyZ`, ilk değer 1 mm. Klavyede de geçerli.
- Ağ araması 3. adıma bağlantısız girince kendiliğinden (en sık 60 sn'de bir), ilerleme, durdurma, ağ/kapı ayarı; kayıtlı makineler (`makineler.js`), adres değişince kart adından tanır.
- G-code dosyası karttan, bilgisayardan (Aç, sürükle-bırak) ve son dosyalardan (`son-gcodelar.json`); ayar değiştirme (`dosyaayar.js`, tabletin koduyla karşılaştırmalı test); kafa ofseti makineninkine çevrilir.
- Karta yorumsuz metin gider (`cardText`), devam dosyası da. ALARM 17'nin nedeni bu diye KANITLANMADI.
- Kesim defteri ve kara kutu (`kayit.js`), sesler. `$SS` bağlantı başına bir kez sorulur.
- Ruling: test kipinde (PLAZMA_DENEME_KLASOR) ana süreç 127.0.0.1 dışına istek atmaz — kendiliğinden arama testte gerçek makineye ulaşmasın — yok
- Ruling: güncelleme denetimi yapılmadı — Plazma Çiz'in yayın adresi yok — yayın başlarsa eklenir
- Bağımsız inceleme yapılmadı. Gerçek ağda arama hiç denenmedi.
- 0.5'e eklendi: kopyalar arasında soğuma beklemesi (tablette var).

Sürüm 0.4.3 (29 Aralık 2026): 2. adımda "Bütün şekiller / Tek şekil" sekmeleri, seçilebilir giriş noktası.
- Şekle özel: hız, kesim/delme yüksekliği, delme süresi, kerf, giriş türü ve boyu, bindirme, yön. Şeklin içinde durur (`s.oz[konturNo]`, `src/sekilayar.js`): taşıma, çevirme, kopyalama ile gider, .plazma dosyasına yazılır.
- Motor kopyası değişmedi. Özel ayar yokken G-code 0.4.2 ile bayt bayt aynı (32 örnek). Aynı ayarı paylaşanlar bir grup olur; seçilen girişli grupta eski motorun kendi başlangıç seçimi kapatılır. Kesimin kendi çizgisini izlediği ayrıca denetlenir.
- Ruling: özel değer yazıldığı sac için geçerli, başka sacda kullanılmaz; giriş noktası her sacda kalır — yanlış hızla kesmesin — yok
- Ruling: elle hız yazılan küçük delikte %60 yavaşlatma uygulanmaz — yazılan hız geçerli — çok hızlı yazılırsa delik bozulur
- Ruling: programın koyduğu giriş komşu parçaya giriyorsa hurdada başka yer aranır (`hurdadaGiris`); kullanıcının seçtiği taşınmaz, kesim durur ve söylenir — yok
- Ruling: özel ayarlı kesimler kendi derinlik düzeyinde sonra kesilir, kesim sırası değişebilir (içteki yine önce) — yok
- Bağımsız inceleme yapılmadı; gerçek makinede denenmedi.
- Denetim: birim 155/155, paketteki pencere testi 69/69. "Kara kutu" testi bir kez düştü: alarm kartı gelince düğme 225 px kayıyor, test eski yere tıklıyordu (ölçüldü); test kartı bekliyor.

Sürüm 0.5.0 (29 Aralık 2026): "2 Yerleşim" adımı (nesting) ve artık rafı. Ekranda 1 Çizim, 2 Yerleşim, 3 Kesim, 4 Makine; koddaki iç numaralar Çizim 1, Kesim 2, Makine 3, Yerleşim 4.
- Motor eski programın `nest-engine.js` kopyası (değişmedi), işçi iş parçacığında (`motor/yerles.js`, `yerlesim-isci.js`). Parça, giriş izleriyle birlikte yer kaplar. Sonuç `src/yerlesim.js` `denetle` ile motordan bağımsız denetlenir, `hazirla` sacın dışına çıkmayı ayrıca denetler.
- Kopyalar arasında `G4 P..` soğuma beklemesi, torç kapalıyken. Kalanı rafa koyma, torçla artık tanıtma (ilk köşe XY sıfırı), eski listeyi içe alma (`plazma-remnants.json`, yalnız okunur). Raf: `artiklar.json`.
- Artık yalnız gerçek kesim bitince raftan düşer (kuru çalıştırma ve yarım kesim düşürmez).
- Bağımsız inceleme yapıldı (0.4.1'den beri ilk). Düzeltilenler, testleriyle (`test/yerlesimekran.test.js`): yerleştirme sürerken ara sonuçtan G-code hazırlanabiliyordu; tek tip parçada satır dizimi girişi görmüyor, sonuç toptan reddediliyordu; geri alma "kesildi" işaretini siliyordu; adedi 0 olan parça engelliyordu; adet değişince 3. adım söylemiyordu; 0,02 mm aralık eksiği.
- 0.4.3'ten kalma hata düzeltildi: yuvarlak köşeli kenarın ortasına konan giriş kenarın ucuna kaçıyordu (100×60 r5'te 45 mm). Giriş seçilmemiş işlerin G-code'u 0.4.3 ile bayt bayt aynı (32 örnek).
- Ruling: köşe tanıtırken "Kesimi başlat" kapalı — ilk köşe iş sıfırını değiştiriyor, eski iş yanlış yerde kesilirdi — yok
- Ruling: Tek tip parçada satır dizimi denetimden geçmezse atılır, normal yerleşim kalır — kırmızı sonuç çıkmasın — bazen biraz daha seyrek dizilir
- Ruling: "90°" seçeneği motorun düz oturan açısını da dener (eğik çizilen dikdörtgen düzelir), adı buna göre yazıldı — motor kopyası değiştirilmiyor — hadde yönü önemliyse "Yok" seçilmeli
- Ruling: masaya sığmayan sac yerleşimde uyarılır, kesim makine sınırı denetiminde durur — yok
- Ertelenen küçükler: program kapalıyken biten kesimde artık raftan düşmez; "Son dosyalar"dan yeniden kesilen iş sacı bilmez; girişler hesaplanırken "Yeter" çalışmaz; son şekil silinip yenisi çizilirse eski adedi alabilir.
- Denetim: birim 175/175 (FreeCAD karşılaştırması dahil), paketteki pencere testi 78/78, 152 rastgele yerleşimde ret yok. Gerçek makinede denenmedi; Windows paketi hiç açılmadı. Simge (ChatGPT) kullanıcı isteğiyle ertelendi.

Sürüm 0.5.1 (29 Aralık 2026): yalnız simge. ChatGPT kullanılmadan çizildi (kullanıcı isteği): `varlik/simge.svg` kaynağı, `simge.icns` ve `simge.ico` ondan üretildi (Windows'ta kenar boşluğu daha az). Program kodu 0.5.0 ile aynı.

Sürüm 0.5.2 (29 Aralık 2026): Kesim → Diğer ayarlar'da "Prob: Tek / İki kademeli", iki kademede "Hızlı iniş" ve "Yavaş ölçüm" kutuları (`src/kesimayar.js`).
- Ruling: ikinci ölçüm satırı `G91 G38.2 Z-50 F..` olarak yazılır — göreli kip satırda yazmazsa tabletin devam kodu "kaldığı noktadan" devamı kapatıyor; devamda yalnız yavaş ölçüm koşar — ikinci ölçüm değmezse 5 mm yerine 50 mm iner
- Kalkma payı kafa ofsetinden 2 mm fazla (en az 3 mm; ofset -2 iken 4 mm). Hızlı inişin ilk değeri 200. Üç ve daha çok kademe elle yazılmıştır, kutu çıkmaz, metne dokunulmaz.
- Denetim: birim 177/177, paketteki pencere testi 79/79; tek kademeli işlerin G-code'u bayt bayt aynı. Gerçek makinede denenmedi, hızlar ölçülmedi.

Sürüm 0.5.3 (29 Aralık 2026): bütün şekillerde En, Boy ve "En boy oranını koru" (`src/geo/duzenle.js` boyutla / olcekle / enBoy, `src/ui/panel.js`).
- Ruling: daire, flanş, yay ve yazı `oran` alanıyla esner (çizim ve kesim yolları aynı noktalardan) — 0.5.2 ve öncesi bu alanı bilmez, oval çizimi yuvarlak açar
- Ruling: flanş uzayınca cıvata delikleri yuvarlak kalır, yerleri kayar; DXF/SVG'de oran bırakılırsa içindeki delikler de oval olur
- Ruling: oran korunurken bütün ölçüler (delik çapı, köşe yarıçapı da) birlikte büyür, köşe tutamağıyla aynı
- İlk durum: daire, yay, yazı, flanş ve DXF'te oran korunur; ötekilerde serbest. Seçim her şekil türü için hatırlanır. Eğik duran şekilde tutamak oranı korur, kutular serbesttir.
- Kanal ortasından büyür; boyu eninden uzun yazılırsa yönü döner. Kanalın uç çizim payı (0,04 mm) eskisi gibi.
- Denetim: birim 182/182, paketteki pencere testi 80/80, eski işlerin G-code'u bayt bayt aynı. Gerçek makinede denenmedi.

Sürüm 0.5.4 (30 Aralık 2026): 3 Kesim'de seçilen kesim yolu silinir ("Bu yolu sil" ya da silme tuşu), listeden geri getirilir.
- İşaret şeklin içinde durur (`s.oz[no].sil`): taşıma, çevirme, kopyalama ve .plazma dosyasıyla gider, sac cinsi değişince kalır. Çizim değişmez.
- Ruling: delik / dış kenar ayrımı bütün çizimden yapılır — dış kenarı silinen delik yine delik ölçüsünde kesilir — yok
- Ruling: silinmiş delik dolu sac sayılır; içindeki parça kesilirse girişinin iz bırakacağı uyarılır, kesim durmaz — yok
- Ruling: yerleştirilmiş işte silme o parçanın bütün kopyalarına uygulanır (öbür özel ayarlar gibi) — tek kopyada silinemez
- Ruling: yazı ya da çizgi sayısı değişince silme işaretleri kalkar — işaret yanlış çizgiye geçmesin — silinen yol geri gelir
- Ruling: "Özel ayarları sil" silinen yolu geri getirmez — kesilmesin denen yol kendiliğinden kesilmesin — yok
- 0.5.3 ve öncesi bu işareti bilmez: aynı dosyada silinen yolu keser.
- Denetim: birim 189/189, paketteki pencere testi 82/82, eski işlerin G-code'u bayt bayt aynı. Gerçek makinede denenmedi.
- 0.5.3 ile ağ araması sahte kartla (kapı 80, Mac'in kendi adresi) denendi: buldu ve bağlandı. Gerçek kartla denenmedi.

Sürüm 0.5.5 (1 Ocak 2027): 4 Makine'de yarım kalan kesim kutusuna "Yarım kalan sacı kullan".
- Kesime başlarken sacın şekli ve hangi kesimin hangi parçanın hangi çizgisi olduğu kesim kaydına yazılır (`meta.sac.kesim`). Düğme, sacı kesilmiş yerleriyle (`dolu`) rafa koyar, sac olarak seçer, adetleri hâlâ gereken parçalara indirir.
- Dolu yere yerleştirmede, elle taşımada ve G-code hazırlarken ayrı ayrı bakılır. Dolu yere uzaklık parça aralığıdır (kenar payı değil): dokunulmamış parçanın yeri yine kullanılabilsin.
- Ruling: kesilen çizginin içi bütünüyle dolu sayılır, yarım kesilen de — parça düşmüş ya da yerinden oynamış olabilir — biraz sac boşa gider
- Ruling: durduğu yer kesin değilse sıradaki çizgi de dolu sayılır; yeri kullanıcı seçtiyse "başlanmış olabilir" işaretli gelir — eski kesiğin üstüne kesmesin — bir parçalık yer boşa gidebilir
- Ruling: sac kullanılınca eski kesime devam edilemez, yerleşim geri alınamaz — iki iş aynı sacı istemesin — vazgeçen parçaları yeniden yerleştirir
- Ruling: düğme yalnız makineye bağlıyken ve yerleştirilmiş işte çıkar — bağlantı yokken kart hâlâ kesiyor olabilir; yerleşimsiz işte sacın ölçüsü bilinmez — yok
- 0.5.4 ve öncesinde başlamış kesimde düğme çıkmaz. Eski sürüm rafı açarsa kesik yerleri bilmez, sacı boş sanar.
- Denetim: birim 196/196, paketteki pencere testi 83/83, eski işlerin G-code'u bayt bayt aynı. Gerçek makinede denenmedi.

Sürüm 0.5.6 (1 Ocak 2027): 2 Yerleşim'de "Yerleştirme yönü": başlangıç köşesi (`ayar.bas`) ve önce hangi eksen boyunca dizileceği (`ayar.dizi`). Sacın dışındaki mor ok gösterir.
- Hata: sıfır ön sağdayken yerleştirme arka sağdan başlıyordu (yalnız sağ/sol'a bakılıp yarım tur çevriliyordu; arka solda da ön soldan başlıyordu). Artık seçim yoksa gerçek sıfır köşesinden başlar.
- Motor değişmedi: sac ve parçalar çevrilip ya da birlikte aynalanıp verilir, sonuç geri çevrilir. Parça aynalı kesilmez.
- Ruling: köşe seçilince kesim sırası da o köşeden başlar — ekrandaki 1 numara seçilen köşede olsun — sıfırdan ilk parçaya boşta yol uzayabilir
- Ruling: iş sıfırı bu seçimden etkilenmez — makinedeki sıfırlama alışkanlığı değişmesin — yok
- Denetim: birim 199/199 (8 yön × 3 döndürme), paketteki pencere testi 84/84, eski işlerin G-code'u bayt bayt aynı.

Sürüm 0.5.7 (1 Ocak 2027): 2 Yerleşim'de parça başına "Sacı doldur" (`yerlesim.doldur`, `motor/yerles.js` `doldurYerles`).
- Tek işaretli: sığdığı kadar. Birden çok işaretli: adetler oran; en çok takım aranır, kalan boşluğa hangisi sığarsa eklenir. İşaretsizler yazılan adet kadar, önce onlar.
- Ruling: doldururken her sac bir kez kullanılır, yeni sac açılmaz — "bu sacı doldur" isteniyor — çok sac isteyen adet yazar
- Ruling: artan boşluk doldurulunca son sayı orandan biraz sapabilir — boş yer kalmasın — tam oran isteyen fazlayı ayırır
- Ruling: en çok 999 kopya, arama süresi sınırlı; sonuç "bulunan en iyi", kanıtlanmış en çok değil
- Ölçüm (1500 × 3000, kullanıcının isofix çizimi, aralık 5, kenar 10, döndürme 90): 75 isofix 17 sn; isofix + 100×60 plaka (oran 1:1) 75 + 80, 15 sn; 5 isofix + kalanı plaka 471, 25 sn. Denetim hatasız.
- Denetim: birim 204/204, paketteki pencere testi 85/85, eski işlerin G-code'u bayt bayt aynı.
