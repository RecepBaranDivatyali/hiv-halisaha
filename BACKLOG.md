# Yapılacaklar (BACKLOG) — H.İ.V. (Halısaha İhtiyacım Var)

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Yayınlama]` Genel Müdürlük sohbetinde `onay hiv-20261206113435` ile Google Play v1.0.3 yüklemesini onayla.
- [ ] `[Yayınlama]` App Store Connect'te v1.0.3 (Build 4 zaten bağlı) için eksik ilk kurulum alanlarını doldur (Gizlilik Politikası URL, Açıklama, Anahtar Kelimeler, Destek URL, Telif Hakkı, İnceleme İletişim Bilgisi, iPhone Ekran Görüntüleri, Birincil Kategori, İçerik Hakları, Yaş Derecelendirmesi, Uygulama Gizliliği, Fiyatlandırma) ve `deploy-ios.yml` → `submit_only` ile incelemeye gönder.
- [ ] `[Yayınlama]` Huawei AppGallery Connect'te H.İ.V. App ID'sini oluşturup `proje.json` → `yayin.huawei.appId` alanına ekle ve Huawei yayınını aç.
- [ ] `[Pazarlama]` Açık yayın için mağaza vitrin metinlerini, ekran görüntüsü senaryolarını (`store-metadata.json`) ve halı saha oyuncuları/kulüpleri büyüme planını hazırla.
- [ ] `[Yayınlama]` Sertleştirilmiş `firestore.rules` (`reports`, `blockedUsers`, kulüp/sohbet kuralları) dosyasını `firebase deploy --only firestore:rules` ile canlıya yayınla.
- [ ] `[Geliştirme]` **Paket 2 — Yarım Akışlar & UX Cilası:** Tıklanabilir WhatsApp maç/kulüp deep link paylaşımı, 81 il hava durumu koordinatları, tüm sekmelerde ortak okunmamış bildirim rozeti, sahte butonların (`PRO`, sabit sürüm, sesli arama) temizlenmesi, `dateUtils.ts` ve `sw.js` düzeltmeleri, Firestore tabanlı değerlendirme/MVP durumu.
- [ ] `[Geliştirme]` Kapalı beta kullanıcılarından gelen geri bildirimleri topla ve kritik UX/performans iyileştirmelerini uygula.

## P2
- [ ] `[Geliştirme]` **Paket 3 — Ölçeklenebilirlik & Performans:** `matches.slots` 1 MB Base64 riskini azaltma (sıkıştırma / Storage hazırlığı), `searchPlayers`/`searchMatches` sorgu iyileştirmesi, `my-club.tsx` N+1 düzeltmesi, `useMemo` stil önbellekleme, `FlatList` geçişi ve `match-room.tsx` re-render optimizasyonu.
- [ ] `[Geliştirme]` **Paket 4 — Yeni Ürün Özellikleri:** Yedekten otomatik asıl kadroya terfi, tek tıkla "Haftaya Tekrarla" maç klonlama & `.ics` takvime ekleme, yapısal maç katılım isteği (Onayla/Reddet) ve Push Bildirimleri (`expo-notifications` / Cloud Functions) hazırlığı.
