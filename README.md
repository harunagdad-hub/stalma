# EBYÜ Satın Alma Yönetim Sistemi (SAYS)

Gerekli: Node.js 22.13 veya üzeri. Ek paket yok (`npm install` gerekmez).

## Deneme
    npm run demo
Tarayıcıda http://127.0.0.1:3000 — hesaplar: `satinalma`, `birim`, `teknik`; parola `deneme1234`.
Deneme verisi `deneme.db` dosyasındadır. Deneme modunu gerçek kullanımda ÇALIŞTIRMAYIN.
Windows'ta: `node server.js --demo` (önce `set DB_FILE=deneme.db`).
Codespaces: aynı komut; 3000 portunu "Private" bırakın.

## Gerçek kullanım
    npm start
İlk açılışta `yonetici` parolası ekrana bir kez yazılır.
Birimlerin erişmesi için sunucuda HTTPS ters vekil (nginx, IIS) arkasında çalıştırın ve `HTTPS=1` verin.
Vekil aynı makinede değilse `HOST` ayarlayın. Parolalar şifresiz ağdan gönderilmemeli.
Not: giriş deneme sınırı IP + kullanıcı adına göredir; vekil arkasında kullanıcı adına göre çalışır.

## Yedek
    npm run yedek
Günlük zamanlayın ve yedeği başka bir diske kopyalayın.

## Akış
Gönderildi → Değerlendirme → (Teknik şartname) → Teklif toplama → Onay → Sipariş → Muayene kabul → Tamamlandı

## Resmi sistemlerle ilişki
EKAP, MYS, TKYS ile otomatik bağlantı YOKTUR. Kayıt numaraları elle girilir, listeler Excel'e aktarılır.
Belgeler taslaktır; kurumunuzun ve resmi sistemlerin ürettiği formların yerine geçmez.

## Sonraki sürüm adayları
Kurum kimlik doğrulaması (LDAP/SSO), KVKK incelemesi.

## E-posta bildirimi (isteğe bağlı)
Sunucuyu şu ortam değişkenleriyle başlatın (bilgileri bilgi işlemden alın, depoya YAZMAYIN):
`SMTP_HOST`, `SMTP_PORT` (465 veya 587), `SMTP_KULLANICI`, `SMTP_PAROLA`, `SMTP_GONDEREN`.
Birim kullanıcılarının e-postası Kullanıcılar sayfasından girilir.

## Dosya ekleri
Dosyalar veritabanında saklanır ve yedeğe dahildir. Dosya başına 5 MB. Virüs taraması yapılmaz.
