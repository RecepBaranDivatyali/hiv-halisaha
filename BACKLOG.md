# Yapılacaklar (BACKLOG) — H.İ.V. (Halısaha İhtiyacım Var)

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Yayınlama]` **Güvenlik dalını yayına al (sırası önemli):** önce `firebase deploy --only firestore:rules` (eski 1.0.4 uygulama ve şu anki site bununla çalışır, testli) → sonra `claude/guvenlik-ve-test` PR'ını birleştir → admin kullanıcı listesini bir kez aç → yeni iOS/Android sürümü. PR kurallardan önce birleşirse sitede kayıt, telefon/IBAN kaydetme ve admin yasaklama bozulur. Ayrıntı: `docs/CLAUDE-CALISMA-GUNLUGU.md`.
- [ ] `[Geliştirme]` **Kalan açıklar (Cloud Functions/Blaze ister):** kulübe herkes +25 puan yazabiliyor; herkes herkese bildirim gönderebiliyor; takım sohbeti karşı takıma kapalı değil. Blaze'e geçilirse sunucu tarafına taşınmalı.
- [ ] `[Geliştirme]` Maç odasında kulübedeki oyuncunun **dolu** bir mevkiyle yer değiştirmesi yeni kurallarla reddediliyor (başkasının yerine dokunmak yasak); arayüz bu seçeneği gizlemeli veya anlaşılır uyarı göstermeli.
- [ ] `[Geliştirme]` **B-08 oturum yarışı:** `AuthContext.tsx:196` `loadSession()` `await` edilmeden çağrılıyor ve `active` guard'ı yok; yavaş AsyncStorage okuması taze auth kullanıcısını ezebilir.
- [ ] `[Geliştirme]` **B-10 hesap silme limiti:** `dbService.ts:3626` aktif maç taraması `limit(150)` ile sabit; `startAfter` sayfalaması ekle.
- [ ] `[Geliştirme]` **B-07 IBAN rol guard'ı:** `updateMatchOrganizerIban` servis katmanında rol kontrolü yok; kural B kaptanını reddettiği için güvenlik açığı değil, yalnız UX/izin reddi riski.
- [ ] `[Yayınlama]` Huawei AppGallery Connect'te H.İ.V. App ID'sini oluşturup `proje.json` → `yayin.huawei.appId` alanına ekle ve Huawei yayınını aç.
- [ ] `[Yayınlama]` `store-metadata.json` (TR ana + EN ikincil) metinlerini Google Play ve Huawei'ye senkronize et (App Store ve HQ ekran görüntüleri yenilendi; Google Play Console vitrin görsellerini `store-assets/android-play/` ile güncelle).
- [ ] `[Geliştirme]` Kapalı beta kullanıcılarından gelen geri bildirimleri topla ve kritik UX/performans iyileştirmelerini uygula.

## P2
- [ ] `[Geliştirme]` *(Altyapı — İsteğe Bağlı)* Firebase Blaze planına geçildiğinde Cloud Functions + `expo-notifications` ile gerçek push bildirimlerini (maç hatırlatma, terfi, davet) ve Firebase Storage medya yüklemeyi kur (mevcut mağaza derlemelerini kırmamak için şimdilik sıfır-native çözümle ertelendi).
