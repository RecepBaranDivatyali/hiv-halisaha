# Claude çalışma günlüğü

Bu dosya Claude'un bu depoda neler yaptığını, nerede kaldığını ve sizin yapmanız gerekenleri anlatır.
Kodlama bilmeyen biri için yazıldı. En yeni kayıt en üstte.

---

## 12 Aralık 2026 — Site bilgisayarda tam ekran (masaüstü düzeni)

**Dal:** `claude/masaustu-gorunum` (PR #5, `main`'e birleştirildi, canlı sitede)

### Kısaca ne oldu

- Site bilgisayarda ortada telefon genişliğinde dar bir sütun olarak açılıyordu. Sebep: `mobile-app/app/_layout.tsx` içinde bilerek konmuş 480 piksellik "telefon çerçevesi".
- Çerçeve kaldırıldı. Artık ekran genişliğine göre üç düzen var:
  - **Telefon (520 piksele kadar):** eskisiyle aynı.
  - **Tablet:** içerik ekranın tamamını kullanıyor, alt sekmeler duruyor.
  - **Bilgisayar (1024 piksel ve üstü):** giriş yaptıktan sonra solda sabit menü (Ana Sayfa, Arama, Maçlar, Kulüpler, Profil, Mesajlar, Ayarlar; yöneticilere Yönetici Paneli) ekranın sol kenarında, içerik kalan genişliğin tamamında (kullanıcı ilk sürümde ortada kaldığını söyleyince genişlik sınırı kaldırıldı). Giriş, kayıt, şifremi unuttum ve tanıtım sayfaları ikiye bölünüyor: solda marka paneli, sağda form.
- Kullanıcının isteğiyle giriş ekranının sağ tarafı admin panelindeki giriş sayfasından esinlenerek düzenlendi: form ortalanmış, kenarlıklı ve hafif yeşil parıltılı bir kartın içinde; soldaki panelde görünen logo ve stadyum arka planı kartta tekrar edilmiyor.
- Yeni dosya: `mobile-app/components/DesktopShell.tsx`. Yeni yazılar EN + TR olarak `i18n/locales/core.ts`'te (`desktop.*`).

### Nasıl denendi

- `npx tsc --noEmit` 0 hata, `npx expo lint` 0 hata, `npx expo export --platform web` başarılı.
- Ekran görüntüsüyle denenemedi: Vercel önizlemesi Vercel girişi istiyor, Claude'un çalıştığı bilgisayara da tarayıcı indirilemiyor. Birleştirmeden önce önizlemeye bilgisayarda bakmak gerekiyor.

---

## 12 Aralık 2026 — Güvenlik, testler ve temizlik

**Dal:** `claude/guvenlik-ve-test` (PR #3 `main`'e birleştirildi ve canlıda; yeni güvenlik kuralları 12 Aralık 2026'da Firebase konsolundan yayınlandı. Belge düzeltmesi ve eski sürüm testleri PR #4'te.)

> **Durum (12 Aralık 2026, 05:37):** Kurallar Firebase konsolundan yayınlandı. Kullanıcı sitede profilde telefon/IBAN kaydetmenin çalıştığını doğruladı. Kalan: yeni iOS/Android sürümü (Apple 1.0.4'ü onayladıktan sonra) ve isteğe bağlı olarak admin paneli kullanıcı listesini bir kez açmak.

### Kısaca ne oldu

1. Veritabanı güvenlik kurallarında **12 açık** bulundu ve bunların çoğu kapatıldı.
2. Herkesin görebildiği **e-posta, telefon ve IBAN** bilgileri gizli bir bölüme taşındı.
3. Kuralları otomatik deneyen **43 test** ve siteyi baştan sona deneyen **1 uçtan uca test** yazıldı.
4. Her GitHub gönderiminde bu testleri kendiliğinden çalıştıran **otomatik kontrol (CI)** eklendi.
5. Belgeler düzeltildi, iki gereksiz kopya klasör/dosya silindi, bir kod uyarısı (lint hatası) giderildi.

### Kapatılan açıklar

Bunlar daha önce giriş yapmış **herhangi bir kullanıcının** yapabildiği şeylerdi:

| Açık | Durum |
|---|---|
| Başkasının oyuncu puanını 0'a çekmek | Kapandı. Puan artık yalnızca maç sonu oylamasının izin verdiği ölçüde değişebiliyor. |
| Başkasının güvenilirlik puanını sıfırlamak | Kapandı. |
| İstatistikleri (maç, galibiyet, MVP) toplu şişirmek | Kapandı. Her seferde en fazla 1 artabiliyor. |
| Kendine 10 puan vermek | Kapandı. |
| Maçtaki tüm kadroyu silmek ya da başkasının yerini almak | Kapandı (BACKLOG'daki B-02). Oyuncu yalnızca kendi yerini değiştirebiliyor. |
| Kendi kendine "ödendi" yazmak | Kapandı. "Ödendi"yi yalnızca organizatör ya da kaptan işaretleyebiliyor. |
| Başkasını yedek kulübesinden ya da yedek sırasından silmek, sırayı değiştirmek | Kapandı. |
| Sahte katılım isteği yazmak | Kapandı. |
| Sohbete "sistem" adına serbest yazı yazmak | Kapandı. Sistem mesajları yalnızca uygulamanın bilinen kalıplarıyla gönderilebiliyor. |
| Yasaklı kullanıcının yazmaya devam etmesi | Kapandı. Yasaklı kullanıcı maç, mesaj, kulüp, puan vb. hiçbir şey yazamıyor; hesabını silebiliyor. |
| Herkesin e-posta, telefon ve IBAN'ı okuyabilmesi | Yeni sürümde kapandı (aşağıda "Gizli bilgiler"). |
| Oy kimliğini rastgele verip aynı oyuncuya defalarca oy vermek | Kapandı. |

**Hâlâ açık olanlar** (çözmek için Firebase'in ücretli Blaze planı ve sunucu kodu gerekir; `BACKLOG.md` P1'de yazılı):

- Herhangi biri bir kulübe +25 puan yazabiliyor.
- Herhangi biri herhangi birine bildirim gönderebiliyor.
- Takım sohbeti karşı takıma tam kapalı değil.

### Gizli bilgiler (e-posta, telefon, IBAN)

- Bu bilgiler artık herkesin okuyabildiği profil yerine `users/{kullanıcı}/private/profile` adlı ayrı bir belgede duruyor.
  Bu belgeyi yalnızca kişinin kendisi ve admin okuyabiliyor.
- Eski kullanıcıların bilgileri, **uygulamanın yeni sürümüyle ilk girişlerinde** kendiliğinden taşınıyor.
  Yeni sürümü hiç açmayan kullanıcının eski bilgileri o zamana kadar açıkta kalır.
- Admin paneli bu bilgileri gizli belgeden okuyup kullanıcı listesinde göstermeye devam ediyor.
- Maç sayfasında organizatörün maça özel girdiği IBAN eskisi gibi görünüyor; bu bilerek böyle.

### Yasaklama

- Admin panelinden yasaklanan kullanıcı için artık `bans/{kullanıcı}` adlı bir kayıt da yazılıyor. Kurallar buna bakıyor.
- Daha önce yasaklanmış kullanıcılar için bu kayıt, admin paneli kullanıcı listesini ilk açtığında kendiliğinden oluşuyor.

### Nasıl denendi

- **Kural testleri (43 test):** Firebase'in bilgisayarda çalışan sahte veritabanında (emülatör) uygulamanın
  gerçek yazma işlemlerinin birebir kopyalarıyla denendi: maça katılma, ayrılma, yedekten otomatik geçiş,
  yedek sırası, kulübe, ödeme, katılım isteği, puan verme, profil oluşturma, IBAN kaydetme, yasaklama, admin işlemleri.
  Ayrıca her açık için "saldırgan" testi yazıldı; hepsi reddediliyor. 14 kişilik dolu bir maçta da denendi.
  Çalıştırmak için: `npm run test:rules` (Java 21 gerekir).
- **Web sitesi uçtan uca testi:** Site, sahte veritabanına bağlanacak şekilde derlenip gerçek bir tarayıcıda açıldı.
  Bir organizatör ve iki oyuncu kayıt oldu; maç kuruldu; oyuncu kaleye geçip sahada nakit ödeyeceğini bildirdi;
  organizatör ödemeyi onayladı; ikinci oyuncu yedek kulübesine girdi; kaledeki oyuncu ayrılınca yedek otomatik kaleye geçti;
  IBAN kaydedildi ve herkese açık profilde görünmediği doğrulandı. Eski tip bir profilin bilgilerinin girişte
  gizli bölüme taşındığı da ayrıca denendi. 7 adımın hepsi başarılı. Ayrıntı: `tests/web-e2e/README.md`.
- Mobil uygulamanın TypeScript denetimi 0 hata, lint 0 hata, admin paneli derlemesi başarılı.
- **Canlı siteye ve gerçek veritabanına hiçbir şey yazılmadı, hiç hesap açılmadı.**

### Bilinen küçük değişiklik

Maç odasında, kulübedeki bir oyuncu **dolu** bir mevkiye geçmek isterse (orada başkası varken yer değiştirme),
yeni kurallar bunu reddeder; çünkü başkasının yerine dokunmak artık yasak. Boş mevkiye geçiş sorunsuz.
Arayüzün bu seçeneği gizlemesi `BACKLOG.md`'ye yazıldı.

### Diğer değişiklikler

- `.github/workflows/ci.yml`: her gönderimde tür denetimi, lint, admin derlemesi ve kural testleri.
- `mobile-app/services/firebaseConfig.ts`: yalnızca `EXPO_PUBLIC_USE_FIREBASE_EMULATOR=1` ile derlenirse sahte veritabanına bağlanır. Normal derlemeyi etkilemez.
- `README.md` eklendi; `AGENTS.md` içindeki yanlış derleme açıklaması ve klasör yolu düzeltildi; `STATE.md` ve `BACKLOG.md` güncellendi.
- Silinenler: `stitch_post_match_rating/` (`mobile-app/assets/stitch/` ile birebir aynı kopya, 3,9 MB) ve hiçbir yerde kullanılmayan `mobile-app/config/firebase.ts`.
- `MatchCountdownCard.tsx` içindeki lint hatası giderildi.

### Aynı gün başka bir görevde yapılanlar (Analytics)

Ayrı bir görevde site ve mobil uygulama Google Analytics'e bağlandı (PR #1 site, PR #2 mobil; ikisi de `main`'e birleştirildi).
Bu dal o değişikliklerin üzerine kuruldu, çakışma yok. Mobil sürüm çıkarılırken `prebuild` komutunun `--clean` olmadan
çalıştırılması gerekiyor; ayrıntı o görevin rehberinde.

---

## Sizin yapmanız gerekenler (sırası önemli)

> **Düzeltme (12 Aralık 2026):** İlk yazdığım sıra yanlıştı. PR önce birleştirilirse yeni site,
> canlıdaki eski kuralların tanımadığı gizli profil belgesine yazmaya çalışır ve şunlar bozulur:
> sitede yeni kayıt, sitede telefon/IBAN kaydetme ve admin panelinde yasaklama. Bu yüzden
> **önce kurallar**, sonra PR. Bu sıra test ortamında denendi.

1. **Güvenlik kurallarını yayınlayın:** `firebase deploy --only firestore:rules`
   PR'ı birleştirmek bunu yapmaz; Vercel ve GitHub kuralları canlıya göndermez, bu komutu ayrıca çalıştırmak gerekir.
   Mağazadaki eski uygulama (1.0.4) ve şu anki site yeni kurallarla çalışmaya devam eder: kayıt, profil ve IBAN kaydetme,
   maça katılma/ayrılma, ödeme, puanlama ve admin yasaklaması test edildi (kural testlerindeki "eski sürüm" bölümü).
   Herkes için tek fark: kulübedeki oyuncuyu **dolu** bir mevkiyle yer değiştirmek artık reddedilir (boş mevkiye geçmek çalışır).
2. **PR #3'ü birleştirin.** Site ve admin paneli Vercel'de otomatik yenilenir.
3. **Admin panelini bir kez açıp kullanıcı listesine girin;** eski yasaklıların kayıtları oluşsun.
4. **Yeni iOS ve Android sürümünü çıkarın.** O zamana kadar eski uygulama telefon/IBAN'ı eskisi gibi açık
   belgeye yazar; kullanıcı yeni siteye ya da yeni sürüme girdiğinde gizli bölüme taşınır.
   Küçük bir yan etki: yeni siteye girmiş biri eski uygulamada profiline bakarsa telefon/IBAN alanını boş görür
   (bilgi kaybolmaz, gizli bölümdedir). Eski uygulamadan hesap silinirse gizli belge kalır; admin panelinden silmek onu da temizler.
5. İsterseniz: Blaze planına geçilirse kalan üç açık (kulüp puanı, bildirim, takım sohbeti) sunucu koduyla kapatılabilir.

## Nerede kaldım

- PR #3 birleştirildi; güvenlik kuralları 12 Aralık 2026'da Firebase konsolundan yayınlandı ve sitede telefon/IBAN kaydetmenin çalıştığı doğrulandı.
- Kısa bir süre (PR #3 birleştikten kurallar yayınlanana kadar, yaklaşık 40 dakika) sitede yeni kayıt ve telefon/IBAN kaydetme hata verdi; bu, yanlış verdiğim yayın sırasından kaynaklandı. Şimdi düzeldi.
- Kalan: Apple 1.0.4'ü onayladıktan sonra yeni iOS ve Android sürümü; isteğe bağlı olarak admin panelinde kullanıcı listesini bir kez açmak (eski yasaklılar zaten engelli kalıyor).
- PR #4: belge düzeltmesi ve eski 1.0.4 uygulamayla uyum testleri, birleştirilmeyi bekliyor.
