# EBYÜ Satın Alma Yönetim Sistemi (SAYS)

Hazırlayan: Harun AĞDAŞ — harun.agdas@erzincan.edu.tr

Birimlerin ihtiyaç bildirdiği, satın alma yetkilisinin değerlendirip teklif topladığı, evrakları hazırlayıp takip ettiği web uygulaması.
Gerekli: Node.js 22.13 veya üzeri. Ek paket yok (`npm install` gerekmez).

## Deneme
    npm run demo
Tarayıcıda http://127.0.0.1:3000 — hesaplar: `satinalma`, `birim`, `teknik`; parola `deneme1234`.
Deneme verisi `deneme.db` dosyasındadır; ekranın üstünde "DENEME SÜRÜMÜ" uyarısı görünür. Deneme modunu gerçek kullanımda ÇALIŞTIRMAYIN.
Windows'ta: `set DB_FILE=deneme.db` sonra `node server.js --demo`.
Codespaces: aynı komut; 3000 portunu "Private" bırakın.

## Windows'ta kolay kullanım (Codespace gerekmez)
1. Node.js 22.13+ kurun (https://nodejs.org). Yönetici izni yoksa taşınabilir ZIP sürümünü indirip `satinalma\node` klasörüne açın (içinde `node.exe` olmalı).
2. Bu depoyu GitHub'dan ZIP olarak indirip bir klasöre açın (ör. `C:\satinalma`).
3. `baslat.bat` dosyasına çift tıklayın; tarayıcı kendiliğinden açılır. Pencere açık kaldığı sürece program çalışır.
4. `deneme.bat` deneme verisiyle, `yedekle.bat` yedek alır.
Güncelleme: yeni ZIP'i indirip dosyaların üzerine yazın (`veri.db` ve `yedek` klasörüne dokunmayın).

## Gerçek kullanım
    npm start
İlk açılışta `yonetici` parolası ekrana bir kez yazılır; ilk girişte değiştirilir.
Kendi bilgisayarınızda yalnız siz kullanacaksanız bu yeterlidir (adres 127.0.0.1, başkası erişemez).
Birimlerin erişmesi için sunucuda HTTPS ters vekil (nginx, IIS) arkasında çalıştırın ve `HTTPS=1` verin.
Vekil aynı makinede değilse `HOST` ayarlayın. Parolalar şifresiz ağdan gönderilmemeli.
Not: giriş deneme sınırı IP + kullanıcı adına göredir; vekil arkasında kullanıcı adına göre çalışır.
Kalıcı kurulumdan önce bilgi güvenliği ve KVKK incelemesi yapılmalıdır.

## Yedek
    npm run yedek
Veri `veri.db` dosyasındadır. Günlük yedek alıp başka bir diske kopyalayın.
Windows'ta günlük otomatik yedek (Görev Zamanlayıcı), klasör yolunu kendinize göre değiştirin:

    schtasks /Create /SC DAILY /ST 18:00 /TN "SAYS Yedek" /TR "cmd /c cd /d C:\satinalma && node yedekle.js"

Linux: `crontab -e` içine `0 18 * * * cd /opt/satinalma && node yedekle.js`.

## Akış
Gönderildi → Değerlendirme → (Teknik şartname) → Teklif toplama → Onay → Sipariş → Muayene kabul → Tamamlandı

Satın alma yetkilisi menüsü: Ana ekran, Talepler, Yeni talep, Sözleşmeler, Evrak, Yönetim, Yardım.
Her talepte sekmeler: Özet, Firmalara gönder, Teklifler, Evrak, Geçmiş. Üstte aşama çubuğu ve "Sıradaki adım" kutusu bulunur.
Her rol için Yardım menüsünde adım adım kılavuz vardır.

## Neler var
- Birim kısıtı: her birim yalnız kendi taleplerini görür; teknik personel yalnız kendisine atananları.
- Katalog (donanım / yazılım), TKYS kod önerileri, DMO desteği, birleştirme.
- Teknik şartname şablonları ve onay akışı.
- Firmalara teklif isteme (e-posta, WhatsApp, Excel formu); gelen Excel/CSV teklif formunu okuyup firma ve fiyatları işleme.
- Yaklaşık maliyet, 22/d limit kontrolü, fiyat karşılaştırma, fiyat geçmişi.
- Resmi yazışma biçiminde taslak belgeler (lüzum onayı, davet, yasaklılık teyidi, onay belgesi, sipariş, sözleşme, muayene).
- Ayarlar'da harcama yetkilisi, gerçekleştirme görevlisi, komisyon üyeleri, bütçe tertibi ve idare adresi bir kez girilir; belgelerin imza blokları ve ilgili alanları otomatik dolar. Her belgede "Word olarak indir" (.doc) ve "Metni kopyala (EBYS)" düğmeleri vardır.
- Yönetim → Mevzuat özeti: ihale usulleri, doğrudan temin ve pazarlık kuralları, 2026 limitleri ve resmî kaynak bağlantıları (özettir, resmî metin değildir).
- Evrak sihirbazı: talep sayfasının Evrak sekmesinde talep geldiği andan ödemeye kadar sıralı adımlar; “ŞİMDİ” kartı o an yapılacak evrakı, taslağı ve yükleme düğmesini gösterir.
- İhale dosyası kontrol listesi, evrak paketi yazdırma, EKAP giriş özeti ve dosya arşivi (ZIP).
- Sözleşmeler: bitiş uyarıları, arıza kayıtları, sözleşme inceleme listesi (4735 md. 7), Excel/CSV'den toplu yükleme.
- İşlem kayıtları (Yönetim → İşlem kayıtları): giriş, değişiklik ve indirmeleri kim yaptı.

## Resmi sistemlerle ilişki
EKAP, MYS, TKYS ile otomatik bağlantı YOKTUR. Kayıt numaraları elle girilir, listeler Excel'e aktarılır.
Belgeler taslaktır; kurumunuzun ve resmi sistemlerin ürettiği formların yerine geçmez. Sözleşme incelemesi ön kontroldür, hukuki görüş yerine geçmez.

## Sonraki sürüm adayları
Kurum kimlik doğrulaması (LDAP/SSO), e-posta ile otomatik gönderim ve teklif alma, KVKK incelemesi.

## E-posta bildirimi (isteğe bağlı)
Sunucuyu şu ortam değişkenleriyle başlatın (bilgileri bilgi işlemden alın, depoya YAZMAYIN):
`SMTP_HOST`, `SMTP_PORT` (465 veya 587), `SMTP_KULLANICI`, `SMTP_PAROLA`, `SMTP_GONDEREN`.
Birim kullanıcılarının e-postası Kullanıcılar sayfasından girilir.

## Dosya ekleri
Dosyalar veritabanında saklanır ve yedeğe dahildir. Dosya başına 5 MB (PDF, Word, Excel, resim, CSV, TXT). Virüs taraması yapılmaz.
