# Yeni plazma programı: tasarım (29 Aralık 2026'da onaylandı, tek ekran değişikliği dahil)

28 Aralık 2026. Kullanıcı bugünkü programı "derme çatma" buluyor; daha kolay çizim, nesting ve artık sac istiyor. Temel özellikler aynen çalışmalı.

## Kullanıcının söyledikleri
- Parçalar hem DXF olarak geliyor hem kendisi çiziyor. İkisi de ilk ekranda, eşit önde.
- Çizim ve G-code hazırlama Mac mouse pad'inden rahat yapılmalı.
- Nesting ve artık parça daha kullanışlı olmalı.
- Kesim, makine bağlantısı ve jog hep aynı ekranda olmalı (29 Aralık).
- G-code, eski programla değil başka bir aracın G-code'uyla karşılaştırılmalı (29 Aralık).

## Yaklaşım
1. **Yeni arayüz, denenmiş motor (öneri).** G-code ve nesting hesabı `openbuilds-control`'den, makine bağlantısı `plazma-tablet`'ten.
2. Bugünkü programı makyajlamak: çabuk, dağınıklık altta kalır.
3. Her şeyi sıfırdan yazmak: kesimde denenmiş kısımlar kaybolur.

Tasarım, 1. yaklaşım önerisiyle birlikte onaylandı ("Rahat, devam et"). 1. adımın iş planı: [plan-1-ciz.md](plan-1-ciz.md).

## Tek ekran
Sekme ve ikinci pencere yok. Ortadaki alan makinenin masasıdır: sac, çizim, takım yolu, iş sıfırı ve torcun canlı yeri aynı yerde görünür.
- **Üst:** bağlantı durumu, dosya, her zaman görünen DUR.
- **Sol:** çizim araçları ve hazır parçalar.
- **Sağ:** sac seçimi, kesime hazırla, kuru çalıştır, kesimi başlat, duraklat. Şekil seçiliyken ölçüleri.
- **Alt:** jog, adım, konum, sıfırlama, home.
- **Yerleştirme ve artık rafı** (3. adım) aynı masanın üstünde çalışır.

Çizimle makinenin karışmaması için:
- Ok tuşları normalde şekli kaydırır. "Klavye ile jog" açılınca makineyi hareket ettirir; açıkken alt şerit renklenir, pencere odağı kaybolunca kendiliğinden kapanır.
- Çizim alanına tıklamak makineyi hiçbir zaman hareket ettirmez.
- Makine hareket ederken Esc ve boşluk tuşu DUR'dur. Kesim sürerken çizim kilitlidir.
- Kesimi başlatmak bir onay ister: sac, sıfırın yeri, kuru mu gerçek mi.

## Mouse pad kuralları (`cizim-denemesi.html` içinde çalışıyor)
- İki parmak kaydırır, kıstırma imlecin olduğu yerde yakınlaştırır.
- Çizim basılı tutmadan: tıkla, götür, tıkla. Sürükleme yalnızca taşımak için.
- Ölçü çizerken yazılır: `120`, Tab, `80`, Enter.
- Uç, orta, merkez ve hiza kendiliğinden yakalanır.
- Hiçbir iş sağ tık ya da orta tuş gerektirmez.

## G-code hazırlama
Tek düğme. Delik içten ve önce, dış kenar dıştan. Hız, delme ve yükseklik sac cinsinden gelen reçeteden. Açık ya da çakışan çizgi varsa G-code verilmez, yeri gösterilir. Doğrulama FreeCAD ile: aynı parçanın kesim yolu FreeCAD'de de üretilir, iki G-code geometrik olarak karşılaştırılır (en çok 0,05 mm). Satırlar karşılaştırılmaz, çünkü araçlar farklı yazar. FreeCAD plazmaya özgü kısmı (torç, delme, prob) üretmez; onu ayrı kurallar denetler. 29 Aralık'ta denendi: flanş 0,020 mm, delikli plaka 0,002 mm; bilerek 0,2 mm kaydırılan kenar ve ters çevrilen yay yakalandı.

## Kapsam dışı
Firmware. Eski programı kaldırmak (yenisi makinede kendini kanıtlayana kadar durur).

## Sıra
1. Çiz + DXF + G-code: [plan-1-ciz.md](plan-1-ciz.md). G-code dosyaya kaydedilir.
2. Aynı ekrana makine: bağlantı, jog, sıfırlama, kesim: [plan-2-makine.md](plan-2-makine.md)
3. Aynı ekrana yerleştirme + artık rafı

## Benim kararlarım (düzeltilebilir)
- Makine öne alındı, yerleştirme üçüncü adıma kaydı.
- Bağlantı Wi-Fi; masaüstünde USB yok (19 Aralık kararıyla aynı).
- Kesim dosyası karta yüklenip SD'den çalışır. Wi-Fi koparsa kesim sürer, DUR ulaşmaz: kablolu acil stop şart.
- Mac ve Windows masaüstü programı, internetsiz çalışır.
- Örnek atılacak bir denemedir; ürün kodu onaydan sonra testleriyle yazılır.
- Örnekte olmayan, 1. adımda gelecekler: kırpma, yay, köşe yuvarlama, yazı, serbest açıyla çevirme, blok (INSERT) içeren DXF, SVG.
