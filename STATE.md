# Proje Durumu (STATE) — H.İ.V. (Halısaha İhtiyacım Var)

## Özet
- Uygulama: **H.İ.V. (Halısaha İhtiyacım Var)** (`com.hiv.halisaha` · slug: `hiv`)
- Teknoloji: Expo SDK 54 / React Native 0.81 (`mobile-app/`, TypeScript) + Vite/React 19 Web Admin (`src/`) + Firebase Auth & Firestore
- Güncel Sürüm: **v1.0.3 (kod 4)** · Durum: **Kapalı Beta**
- Web: 🟢 `https://hiv-halisaha.vercel.app/` (oyuncu web `/` + admin `/admin`)
- Mağazalar: Google Play Kapalı Beta 🟢 (`https://play.google.com/apps/testing/com.hiv.halisaha`) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: `hiv.apk` (78.6 MB)
- Otomasyon: `.github/workflows/deploy-ios.yml` (App Store Connect API otomatik profil), birleşik `npm run build` · Git çalışma alanı temiz (`main`)

## Aktif Görev
AKTIF_GOREV: yok
SOHBET_ROLU: yok

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** `2026-12-04` tarihli Firestore kuralları, Türkçe arama, toplu bildirim, iOS bayrağı ve 404 düzeltmeleri tamamlandı (`main` temiz); yeni sürüm öncesi `npx tsc --noEmit` ve `npm run build` doğrulanıp Yayınlayıcı'ya devredilebilir.
- **Pazarlama:** Kapalı betadan açık yayına geçiş için mağaza vitrin metinleri (`store-metadata.json`, EN varsayılan + TR veya yerel halı saha konumlandırması) ve halı saha topluluğu büyüme planı hazırlanacak.
- **Yayınlayıcı:** Firestore kuralları (`hivhalisaha`) yayınlandı; v1.0.3 (kod 4) imzalı `.aab`/`.apk` derlenip `hq.mjs gonder` ile gönderildi; Google Play için `hiv-20261206113435` yayın talebi açıldı (Genel Müdürlük sohbetinde `onay hiv-20261206113435` bekliyor); iOS CI (`ios-v1.0.3`) tetiklendi (App Store Connect inceleme onayı bekliyor); Huawei AppGallery için `proje.json`'a Huawei App ID eklenmesi gerekiyor.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok.

## Son Değişiklikler
- 2026-12-06: Firestore kuralları (`hivhalisaha`) canlıya yayınlandı; v1.0.3 (kod 4) imzalı Android `.aab`/`.apk` derlenip Genel Müdürlük'e (`hiv-20261206113435`) gönderildi ve iOS CI (`ios-v1.0.3`) tetiklendi.
- 2026-12-05: Üç sohbet kural kitapçığı bölümü (`AGENTS.md` Bölüm 4), `STATE.md` ve `BACKLOG.md` standardı kuruldu.
- 2026-12-04: Firestore kuralları, Türkçe arama, toplu bildirimler, iOS bayrağı ve 404 yönlendirmesi düzeltildi.
- 2026-11-25: v1.0.2 (kod 3) Google Play kapalı betaya yüklendi; iOS CI otomatik provisioning profile ve CocoaPods Release eşleşmesi tamamlandı.
