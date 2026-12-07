# Yapılacaklar (BACKLOG) — H.İ.V. (Halısaha İhtiyacım Var)

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Pazarlama]` **Imoley Studio İlk Tanıtım Videosu (EN + TR):** 6 resmi hesap (`@imoleystudio` EN / `@imoleystudiotr` TR — YouTube, Instagram, TikTok) için Roamo (`Gezgin\pazarlama-ciktilari\roamo-tiktok-*-final.mp4`) ile aynı **`Vibe Coding Diary · Episode N` / `Vibe Coding Günlüğü · Bölüm N`** formatında (9:16 dikey, 24–30 sn, koyu grid + canlı ekran kayıtlı 3B cihaz + nöral seslendirme + kısık müzik, filigransız) ilk tanıtım videolarını `.gitignore`lu `pazarlama-ciktilari/` klasörüne üret (`HQ-PROTOKOL.md` Bölüm 10).
- [ ] `[Yayınlama]` Genel Müdürlük sohbetinde `onay hiv-20261207123303` ile Google Play v1.0.4 yüklemesini onayla; iOS CI (`ios-v1.0.4`) tamamlandığında Apple inceleme durumunu doğrula.
- [ ] `[Yayınlama]` Huawei AppGallery Connect'te H.İ.V. App ID'sini oluşturup `proje.json` → `yayin.huawei.appId` alanına ekle ve Huawei yayınını aç.
- [ ] `[Yayınlama]` `store-metadata.json` (TR ana + EN ikincil) metinlerini Google Play ve Huawei'ye senkronize et (App Store ve HQ ekran görüntüleri yenilendi; Google Play Console vitrin görsellerini `store-assets/android-play/` ile güncelle).
- [ ] `[Geliştirme]` Kapalı beta kullanıcılarından gelen geri bildirimleri topla ve kritik UX/performans iyileştirmelerini uygula.

## P2
- [ ] `[Geliştirme]` *(Altyapı — İsteğe Bağlı)* Firebase Blaze planına geçildiğinde Cloud Functions + `expo-notifications` ile gerçek push bildirimlerini (maç hatırlatma, terfi, davet) ve Firebase Storage medya yüklemeyi kur (mevcut mağaza derlemelerini kırmamak için şimdilik sıfır-native çözümle ertelendi).
