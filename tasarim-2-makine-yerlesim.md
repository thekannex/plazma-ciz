# Tasarım: makine ekranı (0.4) ve yerleşim + artık parça (0.5)

29 Aralık 2026. **Onaylandı (29 Aralık 2026).** 0.4 ve 0.5 yapıldı (yalnız sahte kartla denendi). Çizim araçları kullanıcının kararıyla şimdilik olduğu gibi kalıyor.

## Amaç
Makine ekranı tabletteki işleri yapabilsin; eski programdaki nesting ve artık parça, tek ekranda ve daha kolay kullanılsın.

## Yaklaşım
1. **Denenmiş hesap, yeni ekran (öneri).** Tabletin modülleri ve eski programın yerleşim motoru (`nest-engine.js`) değiştirilmeden kopyalanır, kopya testle denetlenir. Yalnız ekran yazılır.
2. Eski ekranları olduğu gibi taşımak: çabuk, ama "derme çatma" görünüm geri gelir.
3. Hesabı baştan yazmak: denenmiş kısımlar kaybolur.

## Bölüm A: Makine ekranı (0.4)
| Özellik | Davranış |
|---|---|
| Sıfır: tablanın köşesi | Ayarlardaki köşe kullanılır, torç gitmez. Onay ister. |
| Sacın konumu | "Köşe burası" → sıfır buraya. Torcu X yönündeki kenarda en az 300 mm götür → "Kenar noktası" → açı ölçülür. 5° üstü onay ister, 45° üstü reddedilir. |
| Açının etkisi | Kesim, kuru çalıştırma ve çevre dolaşma açıyla döner; çizimde sac eğik görünür. Sıfır değişirse açı geçersiz olur ve kesim başlamaz: yeniden ölç ya da "Açısız devam". |
| Makrolar | Tabletteki hazır liste. Ekle, düzelt, sil. Torcu açan makro ayrıca onay ister. Tabletteki makrolar kendiliğinden gelmez. |
| Makinedeki dosyalar | SD'deki G-code listelenir, açılınca yolu görünür, aynı ön kontrollerle kesilir. Dosyanın aslı değişmez. |
| Alarm | Adı, nedeni, ne yapılacağı ve gereken düğme. |
| Jog hızı | XY ve Z ayrı ayarlanır, hatırlanır. |

DUR, Home ve sınır kuralları aynen kalır. Kesim sürerken bunların hepsi kilitlidir.

## Bölüm B: Yerleşim ve artık (0.5)
Adımlar: **1 Çizim → 2 Yerleşim → 3 Kesim → 4 Makine**. Yerleşim isteğe bağlıdır; tek parça için atlanır.

- **Parçalar:** çizimdeki parçalar kendiliğinden listelenir, yanına adet yazılır. Başka DXF eklenebilir. Delikler parçasıyla gider.
- **Sac:** ölçü yaz ya da artık rafından seç. Makineye sığmayan sac uyarılır.
- **Ayar:** parça arası boşluk, kenar payı, döndürme (yok, 90°, serbest). Boşluk, kesim payı ve girişlerden küçük olamaz.
- **Yerleştir:** sonuç geldikçe görünür, durdurulabilir. Sığmayanlar ayrıca yazılır; gerekirse ikinci sac açılır.
- **Elle:** parça sürüklenir, 90° çevrilir. Çakışan ya da taşan parça kırmızı olur, o hâliyle G-code çıkmaz.
- **Sıra:** kendiliğinden bulunur; delikteki küçük parça önce kesilir. Tıklayarak değiştirilir.
- **Artık rafı:** kesim gerçekten bitince "Kalanı rafa koy" sorulur (ad, malzeme, kalınlık). Kuru çalıştırmada sorulmaz. Raftan kullanılan artık, kesim bitince raftan düşer.
- **Artık Tanıt:** torç parçanın köşelerine götürülür, her köşede "Nokta ekle" denir. İlk nokta iş sıfırı olur. Şekil rafa girer ve çizimde gerçek yerinde durur.
- **Eski artıklar:** eski programın listesi "İçe al" ile kopyalanır, aslına dokunulmaz.

## Denetim
Hepsi önce sahte kartla. Yerleşimde çakışma, taşma ve adet, motordan bağımsız bir hesapla denetlenir. Döndürülmüş ve dizilmiş G-code FreeCAD ile karşılaştırılır. Gerçek makinede her deneme ayrı onayla.

## Kapsam dışı
Çizim araçları, firmware, USB bağlantı, THC kalibrasyonu, tablet uygulaması, bilgisayarlar arası artık paylaşımı.

## Benim kararlarım (düzeltilebilir)
- Önce makine, sonra yerleşim: sac açısı ve Artık Tanıt makine tarafına dayanıyor.
- Tabletin "Adet" sekmesi ayrıca yapılmaz; yerleşimdeki adet aynı işi görür.
- Artık rafı yalnız bu bilgisayarda durur.
- Kesim yarım kalırsa rafa bir şey yazılmaz.

Not (29 Aralık 2026): kopyalar arasında soğuma beklemesi de bu sürüme girecek (tablette var, 0.4.2 karşılaştırmasında eksik bulundu).

Kural (29 Aralık 2026, kullanıcı isteği): **yerleştirmede giriş de hurdada kalmalı.** Delme noktası ve giriş yolu hiçbir parçanın üstüne gelmez, sac dışına taşmaz. Parça, girişiyle birlikte yer kaplar; delik içine konan parçada deliğin girişi de sayılır. Kullanıcının seçtiği giriş noktası (`s.oz[..].giris`) parça dönünce birlikte döner ve değiştirilmez; seçilmemişse `hurdadaGiris` (src/sekilayar.js) yer arar, bulamazsa parça oraya konmaz. Şekle özel ayarlar her kopyaya geçer. Bağımsız denetim bunu ayrıca sınar.
