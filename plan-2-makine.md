# 2. adım: aynı ekranda makine, iş planı

> **Uygulayan için:** ZORUNLU ALT BECERİ: superpowers:subagent-driven-development ya da superpowers:executing-plans. 1. adım ([plan-1-ciz.md](plan-1-ciz.md)) bitince başlar.

**Amaç:** Çizim ekranından çıkmadan makineye bağlanmak, jog yapmak, sıfırlamak ve kesmek.

**Mimari:** Makine mantığı `plazma-tablet`'in ekrandan bağımsız, testli modülleridir (29 Aralık'ta 521/521 test geçti). Değiştirilmeden `makine/tablet/` altına kopyalanır; özetleri `makine/OZET.json`'da tutulur. Ekran bu programa özel yazılır.

**Tasarım:** [tasarim.md](tasarim.md), "Tek ekran"

## Kurallar

- 1. adımın kuralları geçerlidir. Firmware'e dokunulmaz, tabletin dosyaları değiştirilmez.
- **Geliştirme ve testler yalnızca sahte kartla.** Gerçek makineye bağlanmak ve onu hareket ettiren her deneme ayrı onay ister: kullanıcı makine başında, kablolu acil stop elinin altında, ilk denemelerde plazma kaynağı kapalı.
- Torç kapatma `M3 S0`. Duraklatma tabletteki gibidir: tam durunca yumuşak sıfırlama torcu söndürür; devam, yeniden delerek kalınan yerden başlar.
- Kart kesim sürerken başka arayüzle paylaşılmaz.

## Gözden kaçmaması gerekenler

1. **Çizerken basılan tuş makineyi oynatır.** Beklenen: klavye jog'u kapalıyken hiçbir tuş makineye gitmez. → Görev 2
2. **Jog tuşu basılıyken pencere değişir ya da Wi-Fi donar.** Beklenen: jog durur. → Görev 2
3. **Hazırlanan G-code'dan sonra çizim, sıfır ya da reçete değişir.** Beklenen: başlat düğmesi kapanır. → Görev 4
4. **Kesimde Wi-Fi kopar.** Beklenen: "Kesim sürüyor, DUR ulaşmaz, acil stopu kullan" yazar; bağlantı gelince işi yeniden izler. → Görev 4
5. **Kesimde program kapatılır.** Beklenen: önce sorar; kapatmanın kesimi durdurmadığını söyler. → Görev 4

---

### Görev 1: Bağlantı

**Dosyalar:** `makine/kopyala.js`, `makine/tablet/**`, `makine/ag.js`, `src/ui/baglanti.js`, `test/makine.test.js`

**Üretir:** `makineAc() → { session, runner, tara(), baglan(m), kes() }`; olaylar `durum`, `mesaj`.

- [x] **1.** Kopyalananlar: `session.js`, `safety.js`, `native.js`, `jog/`, `fluidnc/`, `net/`, `job/`, `gcode/`, `macros/`; testler için `dev/fake-serial.js` ve `tools/fake-network.mjs`. Klasör düzeni korunur.
- [x] **2.** `ag.js`: HTTP istekleri ve yükleme ana süreçten gider (kartta CORS izni yok); `wifi-files.js`'in beklediği `{ upload, download }` yüzeyini verir. Ağ taraması bilgisayarın yerel /24 ağlarında, yalnızca "Makine ara"ya basınca.
- [x] **3.** Testler: sahte ağda bulma, bağlanma, kopunca yeniden bağlanma, 1,5 sn durum gelmeyince düğmelerin kapanması, ayarsız açılan kartta ("Default (Test Drive)") uyarı ve jog'un kapalı kalması.

### Görev 2: Jog, konum, DUR

**Dosyalar:** `src/ui/jog.js`, `src/ui/dur.js`, `test/jog-ui.test.js`

- [x] **1.** Düğmeler: kısa tık bir adım (0,1 / 1 / 10 / 100), basılı tutma sürekli jog (`ContinuousJogger`). Hız yüzdesi. Home, kilit aç. Hangi düğmenin açık olduğuna `allowedActions` karar verir.
- [x] **2.** Klavye jog'u: açma düğmesi, oklar X/Y, Page Up/Down Z; tuş tekrarı yeni komut üretmez; bırakınca, odak gidince ve 60 sn kullanılmayınca kapanır.
- [x] **3.** DUR: her durumda tıklanabilir. Makine hareket ederken Esc ve boşluk da DUR'dur, yazı kutusundayken bile.
- [x] **4.** Testler: jog kapalıyken ok tuşu → karta 0 bayt; basılıyken `blur` → `0x85`; basılıyken durum 500 ms gelmez → `0x85`; DUR'da `Run` → `0x21`, `Idle` → `M3 S0`; çizim alanına tık → karta 0 bayt.

### Görev 3: Masa ve sıfır

**Dosyalar:** `src/ui/masa.js`, `src/ui/sifir.js`, `test/masa.test.js`

- [x] **1.** Masa sınırı karttaki eksen ayarından okunur (`readAxes`), sabit yazılmaz: gerçek alan 1750×3150, karttaki ayar 1540×3000. Torcun yeri canlı çizilir.
- [x] **2.** "Burayı sıfır yap" (X/Y; Z ayrı), "Sıfıra git" (önce güvenli Z). Sac açısı ölçümü tabletten (`sheet-angle.js`). (sac açısı ölçümü YAPILMADI)
- [x] **3.** Çizim, seçili sıfır köşesine göre masaya oturur. Testler: dört köşede çizimdeki nokta ile makine konumu eşleşir; iş masadan taşarsa kırmızı görünür ve başlatılamaz.

### Görev 4: Kesim

**Dosyalar:** `src/ui/kesim.js`, `test/kesim.test.js`, `test/e2e-makine.js`

- [x] **1.** Akış: hazır G-code → `precheck` → onay penceresi (sac, sıfır köşesi, kuru/gerçek, süre) → karta yükle → SD'den çalıştır (`JobRunner`). Kuru çalıştırma `dryRunText`.
- [x] **2.** Kesimde: torcun geçtiği yol boyanır, yüzde ve kalan süre, hız ±%10, duraklat, DUR. Çizim kilitlidir.
- [x] **3.** Durunca: kaldığı noktadan ya da konturun başından devam (`buildResume`). Elektrik kesintisi kaydı tabletin iş kaydıyla (`JobLog`; `journal.js` kullanılmadı).
- [x] **4.** Testler (sahte kart): flanş baştan sona; kesimde DUR; duraklat ve devam; kesimde Wi-Fi kopması ve geri gelmesi; yükleme yarıda kalırsa kesim başlamaz; hazırladıktan sonra ölçü değişince başlat kapalı; karta giden dosya kaydedilen dosyayla aynı.

### Görev 5: Gerçek makine (kullanıcıyla)

Her satır için ayrı onay; sonuçlar `cnc_control/devir/hafiza/plazma-deneme-gunlugu.md` dosyasına.

- [ ] **1.** Yalnızca bağlan ve konumu izle, hareket yok.
- [ ] **2.** 1 mm jog, yönler, DUR, home.
- [ ] **3.** Kuru çalıştırma; sürerken DUR ve duraklat.
- [ ] **4.** Hurda sacda gerçek kesim: 120×80 ve 4 delikli plaka. Kumpasla ölçülür, reçetedeki kerf buna göre düzeltilir.
