# Proje Durumu (STATE) — H.İ.V. (Halısaha İhtiyacım Var)

## Özet
- Uygulama: **H.İ.V. (Halısaha İhtiyacım Var)** (`com.hiv.halisaha` · slug: `hiv`)
- Teknoloji: Expo SDK 54 / React Native 0.81 (`mobile-app/`, TypeScript) + Vite/React 19 Web Admin (`src/`) + Firebase Auth & Firestore
- Güncel Sürüm: **v1.0.3 (kod 4)** · Durum: **Kapalı Beta**
- Web: 🟢 `https://hiv-halisaha.vercel.app/` (oyuncu web `/` + admin `/admin`)
- Mağazalar: Google Play Kapalı Beta 🟢 (`https://play.google.com/apps/testing/com.hiv.halisaha`) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: `hiv.apk` (78.6 MB)
- Otomasyon: `.github/workflows/deploy-ios.yml` (otomatik profil + `scripts/submit-ios-review.mjs` otomatik inceleme gönderimi), birleşik `npm run build` · Git çalışma alanı temiz (`main`)

## Aktif Görev
AKTIF_GOREV: Denetim İyileştirme Paketleri (Paket 1 → 4)
SOHBET_ROLU: Geliştirici
- [x] Paket 1: Mağaza onayı (UGC Engelle/Şikayet + EULA), EN+TR yasal web sayfaları, kritik buglar, Firestore kuralları
- [x] Paket 2: Deep link paylaşım, 81 il hava durumu, bildirim rozeti, yarım UI temizliği & dateUtils/sw düzeltmeleri
- [x] Paket 3: Ölçeklenebilirlik & performans (Base64/1MB koruması, N+1, sorgular, useMemo, FlatList, match-room)
- [ ] Paket 4: Yeni özellikler (yedekten otomatik terfi, haftaya tekrarla, takvime ekle, yapısal katılım isteği)

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** Paket 1 (UGC/EULA/buglar/Firestore kuralları), Paket 2 (davet linkleri, 81 il hava durumu, bildirim rozeti, UI cilaları, Firestore oy senkronizasyonu) ve Paket 3 (1 MB doküman koruması, Base64 sıkıştırma, N+1 batch sorgu, `useMemo` stil önbellekleme, `FlatList`, `CountdownTicker`/`WeatherAlertCard` memoization) tamamlandı (`tsc` + `npm run build` 0 hata). Şimdi son paket olan Paket 4 uygulanıyor.
- **Pazarlama:** Kapalı betadan açık yayına geçiş için mağaza vitrin metinleri (`store-metadata.json`, EN varsayılan + TR veya yerel halı saha konumlandırması) ve halı saha topluluğu büyüme planı hazırlanacak.
- **Yayınlayıcı:** Firestore kuralları (`hivhalisaha`) yayınlandı; v1.0.3 (kod 4) imzalı `.aab`/`.apk` derlenip `hq.mjs gonder` ile gönderildi; Google Play için `hiv-20261206113435` yayın talebi açıldı (Genel Müdürlük sohbetinde `onay hiv-20261206113435` bekliyor). iOS CI (`ios-v1.0.3`) App Store Connect'e başarıyla yüklendi; `scripts/submit-ios-review.mjs` ile v1.0.3 (Build 4) sürümü oluşturuldu ve build bağlandı, ancak Apple ilk inceleme için App Store Connect'teki eksik ilk kurulum alanlarının (Gizlilik Politikası URL, Açıklama, Anahtar Kelimeler, Destek URL, Telif Hakkı, İnceleme İletişim Bilgisi, iPhone Ekran Görüntüleri, Birincil Kategori, İçerik Hakları, Yaş Derecelendirmesi, Uygulama Gizliliği, Fiyatlandırma) tamamlanmasını bekliyor. Huawei AppGallery için `proje.json`'a Huawei App ID eklenmesi gerekiyor.

## Bilinen Sorunlar
- Bilinen açık P0 sorun yok.

## Son Değişiklikler
- 2026-12-07: Paket 3 (Ölçeklenebilirlik & Performans) tamamlandı: Base64 görsel sıkıştırma (120 KB) + `matches.slots`/mesaj 1 MiB doküman koruması, `getUserProfilesByIds` ile `my-club`/`conversations` N+1 giderimi, koleksiyon `limit()` + TR/ASCII şehir eşleşmesi, 13+ ekranda `useMemo` stil önbellekleme, `chat-detail`/`matches`/`InvitePlayerModal` `FlatList` geçişi ve `CountdownTicker`/`WeatherAlertCard` `React.memo` izolasyonu (0 TS/build hatası).
- 2026-12-07: Paket 2 (Yarım Akışlar & UX Cilası) tamamlandı: WhatsApp tıklanabilir maç/kulüp davet linkleri (`matchId`/`clubId` route desteği), 81 il hava durumu koordinatları, tüm sekmelerde ortak okunmamış bildirim rozeti (`useUnreadNotifications`), `SideMenu` (`PRO`/dinamik sürüm) & `MatchStoryModal` düzeltmeleri, profilde kulüp logosu & e-posta doğrulama aksiyonu, `rate-match` Firestore oy senkronizasyonu, gerçek kulüp galibiyet oranı, `dateUtils` gelecek hafta/esnek saat ve çift dilli `sw.js` (0 TS/build hatası).
- 2026-12-07: Paket 1 (Mağaza Onayı & Güvenlik) tamamlandı: Apple UGC Guideline 1.2 şikayet (`ReportModal`, `reports` koleksiyonu) ve kullanıcı engelleme (`blockedUsers`, Ayarlar Engellenenler), tam EN+TR Kullanım Koşulları (`/terms`), çift dilli `privacy.html`/`delete-account.html`, silinen oyuncu arama filtresi, admin `approval→request` & `joinedPlayersCount` & `admins/{uid}` düzeltmeleri, ban sebebi uyarısı ve sertleştirilmiş `firestore.rules` (0 TS/build hatası).
- 2026-12-06: Oyuncu uygulamasına (`mobile-app/`) sıfır native bağımlılıklı tam çift dil (EN varsayılan + TR, 1.825 anahtar, 0 çakışma) i18n desteği eklendi; tüm ekran/modal/servisler, `settings`/`login`/`onboarding`/`SideMenu` dil seçicileri, iOS `locales` ve Web `lang="en"` güncellenip `tsc --noEmit` ve `npm run build` 0 hatayla doğrulandı.
- 2026-12-06: `.github/workflows/deploy-ios.yml` ve `scripts/submit-ios-review.mjs` ile App Store Connect API otomatik inceleme gönderimi eklendi; v1.0.3 (Build 4) App Store Connect'te sürüme bağlandı, ilk yayın için App Store Connect zorunlu vitrin/gizlilik/yaş/fiyat alanları bekleniyor.
- 2026-12-06: Firestore kuralları (`hivhalisaha`) canlıya yayınlandı; v1.0.3 (kod 4) imzalı Android `.aab`/`.apk` derlenip Genel Müdürlük'e (`hiv-20261206113435`) gönderildi ve iOS CI (`ios-v1.0.3`) tetiklendi.
- 2026-12-05: Üç sohbet kural kitapçığı bölümü (`AGENTS.md` Bölüm 4), `STATE.md` ve `BACKLOG.md` standardı kuruldu.
- 2026-12-04: Firestore kuralları, Türkçe arama, toplu bildirimler, iOS bayrağı ve 404 yönlendirmesi düzeltildi.
- 2026-11-25: v1.0.2 (kod 3) Google Play kapalı betaya yüklendi; iOS CI otomatik provisioning profile ve CocoaPods Release eşleşmesi tamamlandı.
