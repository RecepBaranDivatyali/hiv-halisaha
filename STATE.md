# Proje Durumu (STATE) — H.İ.V. (Halısaha İhtiyacım Var)

## Özet
- Uygulama: **H.İ.V. (Halısaha İhtiyacım Var)** (`com.hiv.halisaha` · slug: `hiv`)
- Teknoloji: Expo SDK 54 / React Native 0.81 (`mobile-app/`, TypeScript) + Vite/React 19 Web Admin (`src/`) + Firebase Auth & Firestore
- Güncel Sürüm: **v1.0.3 (kod 4)** · Durum: **Kapalı Beta**
- Web: 🟢 `https://hiv-halisaha.vercel.app/` (oyuncu web `/` + admin `/admin`)
- Mağazalar: Google Play Kapalı Beta 🟢 (`https://play.google.com/apps/testing/com.hiv.halisaha`) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: `hiv.apk` (78.6 MB)
- Otomasyon: `.github/workflows/deploy-ios.yml` (otomatik profil + `scripts/submit-ios-review.mjs` otomatik inceleme gönderimi), birleşik `npm run build` · Git çalışma alanı temiz (`main`)

## Aktif Görev
AKTIF_GOREV: Çift dil (EN varsayılan + TR) i18n desteği
SOHBET_ROLU: Geliştirici
- [ ] Aşama 1: i18n altyapısı, servis katmanı ve uygulama/web yapılandırması
- [ ] Aşama 2: Tüm mobil ekranlar, bileşenler ve dil seçiciler
- [ ] Aşama 3: TypeScript, artık Türkçe taraması ve birleşik build denetimi
- [ ] Aşama 4: Belgeleme (STATE.md / BACKLOG.md) ve temiz git commit/push

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** `2026-12-04` tarihli Firestore kuralları, Türkçe arama, toplu bildirim, iOS bayrağı ve 404 düzeltmeleri tamamlandı (`main` temiz); yeni sürüm öncesi `npx tsc --noEmit` ve `npm run build` doğrulanıp Yayınlayıcı'ya devredilebilir.
- **Pazarlama:** Kapalı betadan açık yayına geçiş için mağaza vitrin metinleri (`store-metadata.json`, EN varsayılan + TR veya yerel halı saha konumlandırması) ve halı saha topluluğu büyüme planı hazırlanacak.
- **Yayınlayıcı:** Firestore kuralları (`hivhalisaha`) yayınlandı; v1.0.3 (kod 4) imzalı `.aab`/`.apk` derlenip `hq.mjs gonder` ile gönderildi; Google Play için `hiv-20261206113435` yayın talebi açıldı (Genel Müdürlük sohbetinde `onay hiv-20261206113435` bekliyor). iOS CI (`ios-v1.0.3`) App Store Connect'e başarıyla yüklendi; `scripts/submit-ios-review.mjs` ile v1.0.3 (Build 4) sürümü oluşturuldu ve build bağlandı, ancak Apple ilk inceleme için App Store Connect'teki eksik ilk kurulum alanlarının (Gizlilik Politikası URL, Açıklama, Anahtar Kelimeler, Destek URL, Telif Hakkı, İnceleme İletişim Bilgisi, iPhone Ekran Görüntüleri, Birincil Kategori, İçerik Hakları, Yaş Derecelendirmesi, Uygulama Gizliliği, Fiyatlandırma) tamamlanmasını bekliyor. Huawei AppGallery için `proje.json`'a Huawei App ID eklenmesi gerekiyor.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok.

## Son Değişiklikler
- 2026-12-06: `.github/workflows/deploy-ios.yml` ve `scripts/submit-ios-review.mjs` ile App Store Connect API otomatik inceleme gönderimi eklendi; v1.0.3 (Build 4) App Store Connect'te sürüme bağlandı, ilk yayın için App Store Connect zorunlu vitrin/gizlilik/yaş/fiyat alanları bekleniyor.
- 2026-12-06: Firestore kuralları (`hivhalisaha`) canlıya yayınlandı; v1.0.3 (kod 4) imzalı Android `.aab`/`.apk` derlenip Genel Müdürlük'e (`hiv-20261206113435`) gönderildi ve iOS CI (`ios-v1.0.3`) tetiklendi.
- 2026-12-05: Üç sohbet kural kitapçığı bölümü (`AGENTS.md` Bölüm 4), `STATE.md` ve `BACKLOG.md` standardı kuruldu.
- 2026-12-04: Firestore kuralları, Türkçe arama, toplu bildirimler, iOS bayrağı ve 404 yönlendirmesi düzeltildi.
- 2026-11-25: v1.0.2 (kod 3) Google Play kapalı betaya yüklendi; iOS CI otomatik provisioning profile ve CocoaPods Release eşleşmesi tamamlandı.
