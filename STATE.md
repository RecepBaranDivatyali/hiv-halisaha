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
- **Pazarlama:** Imoley Studio 6 resmi hesap (`@imoleystudio` EN / `@imoleystudiotr` TR) için **Vibe Coding Diary · Episode 2 / Bölüm 2** ilk tanıtım videoları (`pazarlama-ciktilari/hiv-video-tr-final.mp4` ve `hiv-video-en-final.mp4`, Ankara pilot açılış vurgulu, `1080×1920`) ile paylaşım/ElevenLabs ses takas paketi hazırlandı; ayrıca `store-metadata.json` ve büyüme planı tamam. Sonraki adım 6 hesapta paylaşım ve mağaza dönüşüm (CVR) takibi.
- **Yayınlayıcı:** `v1.0.4 (kod 5)` Google Play `alpha` kanalına doğrudan yayınlandı (`✅ google tamam`), HQ portföyü güncellendi ve Web (`main`) canlı. `firestore.rules` içindeki 1.000 ifade CEL sınırı P0 hatası Firestore Emülatörü (11/11 test) ile doğrulanarak düzeltildi ve canlıya yayınlandı (`4153141`). Apple `2.1.0 Information Needed` mesajına canlı uçtan uca demo videosu (`store-assets/app-review-demo-v1.0.4.mp4`) ve 7 maddelik yanıt + Notes eklenerek **iOS v1.0.4 (Build 5) tekrar `Waiting for Review` durumuna gönderildi**. Sırada Apple inceleme sonucu takibi, Huawei App ID eklenmesi ve Google Play vitrin senkronizasyonu var.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok.

## Son Değişiklikler
- 2026-12-09: Imoley Studio ilk tanıtım videoları (**Vibe Coding Diary · Episode 2 / Bölüm 2**, Ankara pilot açılış odaklı `1080×1920` filigransız EN + TR MP4, ElevenLabs ses takas betiği ve 6 hesap paylaşım rehberi) `.gitignore` kapsamındaki `pazarlama-ciktilari/` klasörüne üretildi.
- 2026-12-08: `firestore.rules` 1.000 ifade CEL sınırı P0 hatası düzeltilip emülatörde (11/11) doğrulandı ve canlıya yayınlandı (`4153141`); Apple `2.1.0 Information Needed` için canlı uçtan uca demo videosu (`store-assets/app-review-demo-v1.0.4.mp4`) + 7 maddelik yanıt ve Notes gönderilerek **iOS v1.0.4 (Build 5)** tekrar `Waiting for Review` durumuna alındı.
- 2026-12-07: **v1.0.4 (kod 5)** Google Play `alpha` kanalına `hq.mjs yayinla` ile doğrudan yayınlandı; `ios-v1.0.4` CI ile önceki 1.0.3 talebi otomatik değiştirilip **iOS v1.0.4 (Build 5)** Apple İncelemesine (`WAITING_FOR_REVIEW`, `8645f0ab-95eb-463d-9f97-c83b71ec4929`) gönderildi; `firestore.rules` canlıda ve HQ portföyü güncellendi.
- 2026-12-07: iOS v1.0.3 (Build 4) yeni 6 adet `1206×2622` Dynamic Island ekran görüntüsü (`store-assets/ios-appstore/`), `store-assets/android-play/` & HQ portföy yenilemesi ve canlı demo inceleme hesabıyla birlikte Apple İncelemesine (`WAITING_FOR_REVIEW`, Submission ID: `11968649-3a54-43ed-b9b9-d6c4ee1a19b0`) gönderildi.
- 2026-12-07: Pazarlama paketi tamamlandı: Türkiye odaklı mağaza vitrin metinleri (`store-metadata.json`), v1.0.3 ekran görüntüsü & Feature Graphic brief'i (`docs/marketing/screenshot-brief.md`) ve 90 günlük büyüme planı (`docs/marketing/growth-plan-tr.md`) oluşturuldu.
- 2026-12-07: Paket 4 (Yeni Ürün Özellikleri) tamamlandı: Yedekten otomatik asıl kadroya terfi (`leaveMatchSlot`), tek tıkla "Haftaya Tekrarla" maç klonlama (`cloneMatchForNextWeek`), sıfır native bağımlılıklı `.ics`/Google Takvim dışa aktarımı (`utils/calendar.ts`), yapısal maç katılım istekleri (`requestJoinMatch` / `respondToMatchJoinRequest` + `match-room` Onayla/Reddet kartı), bildirim tercihi Firestore senkronizasyonu ve `firestore.rules` güncellemesi (0 TS/build hatası).
- 2026-12-07: Paket 3 (Ölçeklenebilirlik & Performans) tamamlandı: Base64 görsel sıkıştırma (120 KB) + `matches.slots`/mesaj 1 MiB doküman koruması, `getUserProfilesByIds` ile `my-club`/`conversations` N+1 giderimi, koleksiyon `limit()` + TR/ASCII şehir eşleşmesi, 13+ ekranda `useMemo` stil önbellekleme, `chat-detail`/`matches`/`InvitePlayerModal` `FlatList` geçişi ve `CountdownTicker`/`WeatherAlertCard` `React.memo` izolasyonu (0 TS/build hatası).
- 2026-12-07: Paket 2 (Yarım Akışlar & UX Cilası) tamamlandı: WhatsApp tıklanabilir maç/kulüp davet linkleri (`matchId`/`clubId` route desteği), 81 il hava durumu koordinatları, tüm sekmelerde ortak okunmamış bildirim rozeti (`useUnreadNotifications`), `SideMenu` (`PRO`/dinamik sürüm) & `MatchStoryModal` düzeltmeleri, profilde kulüp logosu & e-posta doğrulama aksiyonu, `rate-match` Firestore oy senkronizasyonu, gerçek kulüp galibiyet oranı, `dateUtils` gelecek hafta/esnek saat ve çift dilli `sw.js` (0 TS/build hatası).
- 2026-12-07: Paket 1 (Mağaza Onayı & Güvenlik) tamamlandı: Apple UGC Guideline 1.2 şikayet (`ReportModal`, `reports` koleksiyonu) ve kullanıcı engelleme (`blockedUsers`, Ayarlar Engellenenler), tam EN+TR Kullanım Koşulları (`/terms`), çift dilli `privacy.html`/`delete-account.html`, silinen oyuncu arama filtresi, admin `approval→request` & `joinedPlayersCount` & `admins/{uid}` düzeltmeleri, ban sebebi uyarısı ve sertleştirilmiş `firestore.rules` (0 TS/build hatası).
- 2026-12-06: Oyuncu uygulamasına (`mobile-app/`) sıfır native bağımlılıklı tam çift dil (EN varsayılan + TR, 1.825 anahtar, 0 çakışma) i18n desteği eklendi; tüm ekran/modal/servisler, `settings`/`login`/`onboarding`/`SideMenu` dil seçicileri, iOS `locales` ve Web `lang="en"` güncellenip `tsc --noEmit` ve `npm run build` 0 hatayla doğrulandı.
