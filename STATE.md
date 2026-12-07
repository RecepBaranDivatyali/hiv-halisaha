# Proje Durumu (STATE) — H.İ.V. (Halısaha İhtiyacım Var)

## Özet
- Uygulama: **H.İ.V. (Halısaha İhtiyacım Var)** (`com.hiv.halisaha` · slug: `hiv`)
- Teknoloji: Expo SDK 54 / React Native 0.81 (`mobile-app/`, TypeScript) + Vite/React 19 Web Admin (`src/`) + Firebase Auth & Firestore
- Güncel Sürüm: **v1.0.4 (kod 5)** · Durum: **Kapalı Beta**
- Web: 🟢 `https://hiv-halisaha.vercel.app/` (oyuncu web `/` + admin `/admin`)
- Mağazalar: Google Play Kapalı Beta 🟢 (v1.0.4 / kod 5 yayında) · Apple App Store 🟡 (v1.0.4 / Build 5 İncelemede) · Huawei AppGallery (—) · Portföy APK: `hiv.apk` (78.9 MB)
- Otomasyon: `.github/workflows/deploy-ios.yml` (otomatik profil + `scripts/submit-ios-review.mjs` otomatik inceleme gönderimi), birleşik `npm run build` · Git çalışma alanı temiz (`main`)

## Aktif Görev
AKTIF_GOREV: yok
SOHBET_ROLU: yok

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** Denetim sonrası iyileştirme serisi (Paket 1–4) ve tam çift dil (EN varsayılan + TR) desteği tamamlandı (`tsc --noEmit` + `npm run build` 0 hata, `main` temiz). Yayınlayıcı'nın güncel `firestore.rules` dosyasını canlıya yayınlaması (`firebase deploy --only firestore:rules`) ve sonraki mağaza sürümünü (v1.0.4) derlemesi; Pazarlama'nın ise EN+TR vitrin metinlerini hazırlaması bekliyor.
- **Pazarlama:** Türkiye odaklı mağaza vitrin metinleri (`store-metadata.json`, TR ana + EN ikincil), 6 ekranlık v1.0.3 ekran görüntüsü & Feature Graphic brief'i (`docs/marketing/screenshot-brief.md`) ve 90 günlük Türkiye büyüme planı (`docs/marketing/growth-plan-tr.md`) hazırlandı ve Yayınlayıcı'ya devredildi; sonraki adım açık yayın sonrası ilk sosyal medya içerikleri ve mağaza dönüşüm (CVR) takibi.
- **Yayınlayıcı:** Güncel `firestore.rules` (`hivhalisaha`) canlıya yayınlandı; `npx tsc --noEmit` ve birleşik `npm run build` 0 hatayla geçti. Sürüm **v1.0.4 (kod 5)**'e artırıldı, imzalı Android `.aab` (55.8 MB) ve `.apk` (78.9 MB) derlendi. Yeni özerk yayın akışı (`hq.mjs yayinla --magaza google`) ile **Google Play `alpha` kanalına v1.0.4 (kod 5) doğrudan yayınlandı (`✅ google tamam`)** ve `hq.mjs gonder` ile Genel Müdürlük portföyü güncellendi. iOS `ios-v1.0.4` CI tamamlanıp eski `1.0.3` incelemesi otomatik iptal edildi ve **v1.0.4 (Build 5) Apple İncelemesine (`WAITING_FOR_REVIEW`, Submission ID: `8645f0ab-95eb-463d-9f97-c83b71ec4929`) gönderildi**. Sırada Google Play/Huawei vitrin senkronizasyonu (`store-metadata.json`), Huawei App ID tanımlaması ve Apple inceleme takibi var.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok.

## Son Değişiklikler
- 2026-12-07: **v1.0.4 (kod 5)** Google Play `alpha` kanalına `hq.mjs yayinla` ile doğrudan yayınlandı; `ios-v1.0.4` CI ile önceki 1.0.3 talebi otomatik değiştirilip **iOS v1.0.4 (Build 5)** Apple İncelemesine (`WAITING_FOR_REVIEW`, `8645f0ab-95eb-463d-9f97-c83b71ec4929`) gönderildi; `firestore.rules` canlıda ve HQ portföyü güncellendi.
- 2026-12-07: iOS v1.0.3 (Build 4) yeni 6 adet `1206×2622` Dynamic Island ekran görüntüsü (`store-assets/ios-appstore/`), `store-assets/android-play/` & HQ portföy yenilemesi ve canlı demo inceleme hesabıyla birlikte Apple İncelemesine (`WAITING_FOR_REVIEW`, Submission ID: `11968649-3a54-43ed-b9b9-d6c4ee1a19b0`) gönderildi.
- 2026-12-07: Pazarlama paketi tamamlandı: Türkiye odaklı mağaza vitrin metinleri (`store-metadata.json`), v1.0.3 ekran görüntüsü & Feature Graphic brief'i (`docs/marketing/screenshot-brief.md`) ve 90 günlük büyüme planı (`docs/marketing/growth-plan-tr.md`) oluşturuldu.
- 2026-12-07: Paket 4 (Yeni Ürün Özellikleri) tamamlandı: Yedekten otomatik asıl kadroya terfi (`leaveMatchSlot`), tek tıkla "Haftaya Tekrarla" maç klonlama (`cloneMatchForNextWeek`), sıfır native bağımlılıklı `.ics`/Google Takvim dışa aktarımı (`utils/calendar.ts`), yapısal maç katılım istekleri (`requestJoinMatch` / `respondToMatchJoinRequest` + `match-room` Onayla/Reddet kartı), bildirim tercihi Firestore senkronizasyonu ve `firestore.rules` güncellemesi (0 TS/build hatası).
- 2026-12-07: Paket 3 (Ölçeklenebilirlik & Performans) tamamlandı: Base64 görsel sıkıştırma (120 KB) + `matches.slots`/mesaj 1 MiB doküman koruması, `getUserProfilesByIds` ile `my-club`/`conversations` N+1 giderimi, koleksiyon `limit()` + TR/ASCII şehir eşleşmesi, 13+ ekranda `useMemo` stil önbellekleme, `chat-detail`/`matches`/`InvitePlayerModal` `FlatList` geçişi ve `CountdownTicker`/`WeatherAlertCard` `React.memo` izolasyonu (0 TS/build hatası).
- 2026-12-07: Paket 2 (Yarım Akışlar & UX Cilası) tamamlandı: WhatsApp tıklanabilir maç/kulüp davet linkleri (`matchId`/`clubId` route desteği), 81 il hava durumu koordinatları, tüm sekmelerde ortak okunmamış bildirim rozeti (`useUnreadNotifications`), `SideMenu` (`PRO`/dinamik sürüm) & `MatchStoryModal` düzeltmeleri, profilde kulüp logosu & e-posta doğrulama aksiyonu, `rate-match` Firestore oy senkronizasyonu, gerçek kulüp galibiyet oranı, `dateUtils` gelecek hafta/esnek saat ve çift dilli `sw.js` (0 TS/build hatası).
- 2026-12-07: Paket 1 (Mağaza Onayı & Güvenlik) tamamlandı: Apple UGC Guideline 1.2 şikayet (`ReportModal`, `reports` koleksiyonu) ve kullanıcı engelleme (`blockedUsers`, Ayarlar Engellenenler), tam EN+TR Kullanım Koşulları (`/terms`), çift dilli `privacy.html`/`delete-account.html`, silinen oyuncu arama filtresi, admin `approval→request` & `joinedPlayersCount` & `admins/{uid}` düzeltmeleri, ban sebebi uyarısı ve sertleştirilmiş `firestore.rules` (0 TS/build hatası).
- 2026-12-06: Oyuncu uygulamasına (`mobile-app/`) sıfır native bağımlılıklı tam çift dil (EN varsayılan + TR, 1.825 anahtar, 0 çakışma) i18n desteği eklendi; tüm ekran/modal/servisler, `settings`/`login`/`onboarding`/`SideMenu` dil seçicileri, iOS `locales` ve Web `lang="en"` güncellenip `tsc --noEmit` ve `npm run build` 0 hatayla doğrulandı.
- 2026-12-06: `.github/workflows/deploy-ios.yml` ve `scripts/submit-ios-review.mjs` ile App Store Connect API otomatik inceleme gönderimi eklendi; v1.0.3 (Build 4) App Store Connect'te sürüme bağlandı, ilk yayın için App Store Connect zorunlu vitrin/gizlilik/yaş/fiyat alanları bekleniyor.
- 2026-12-06: Firestore kuralları (`hivhalisaha`) canlıya yayınlandı; v1.0.3 (kod 4) imzalı Android `.aab`/`.apk` derlenip Genel Müdürlük'e (`hiv-20261206113435`) gönderildi ve iOS CI (`ios-v1.0.3`) tetiklendi.
