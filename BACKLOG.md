# Yapılacaklar (BACKLOG) — H.İ.V. (Halısaha İhtiyacım Var)

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Yayınlama]` Huawei AppGallery Connect'te H.İ.V. App ID'sini oluşturup `proje.json` → `yayin.huawei.appId` alanına ekle ve Huawei yayınını aç.
- [ ] `[Yayınlama]` `store-metadata.json` (TR ana + EN ikincil) metinlerini Google Play ve Huawei'ye senkronize et (App Store ve HQ ekran görüntüleri yenilendi; Google Play Console vitrin görsellerini `store-assets/android-play/` ile güncelle).
- [ ] `[Geliştirme]` Kapalı beta kullanıcılarından gelen geri bildirimleri topla ve kritik UX/performans iyileştirmelerini uygula.

## P2
- [ ] `[Geliştirme]` *(Altyapı — İsteğe Bağlı)* Firebase Blaze planına geçildiğinde Cloud Functions + `expo-notifications` ile gerçek push bildirimlerini (maç hatırlatma, terfi, davet) ve Firebase Storage medya yüklemeyi kur (mevcut mağaza derlemelerini kırmamak için şimdilik sıfır-native çözümle ertelendi).
