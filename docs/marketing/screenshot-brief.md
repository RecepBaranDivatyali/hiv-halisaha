# H.İ.V. — Mağaza Ekran Görüntüsü & Feature Graphic Brief'i (v1.0.3)

> [!WARNING]
> **ÖNEMLİ UYARI (Açık Yayın Öncesi Zorunlu Yenileme):**
> Portföy klasöründeki mevcut `ekran/1.jpg–4.jpg` görselleri eski tasarım diline aittir ve gerçek bir futbolcu adı (`KEREM AKTÜRKOĞLU`) ile eski örnek kulüp/saha adları (`ARENA X`, `VANGUARD FC`) içermektedir.
> Apple App Store ve Google Play'de **kişilik hakları / marka ihlali kaynaklı ret riskini sıfırlamak** ve v1.0.3'ün güncel Volt Kinetic arayüzünü göstermek için açık yayına çıkmadan önce aşağıdaki 6 ekran senaryosuna göre görseller mutlaka yenilenmelidir.

---

## 1. Görsel Dil ve Tasarım Kuralları

- **Tema:** Uygulama içi varsayılan `dark-neon` (Volt Kinetic)
  - **Zemin:** `#0A0D10` / `#0e0e0e` (Derin Karbon Siyah)
  - **Ana Vurgu:** `#8eff71` / `#B4FF39` (Neon Çim Yeşili)
  - **Uyarı / İkincil Vurgu:** `#ff7351` (Mercan)
  - **Tipografi:** Kalın geometrik başlık (`Lexend` / `Manrope` tarzı, büyük ve tek bakışta okunabilir — 5–7 kelimeyi aşmamalı)
- **Örnek Veri Kuralı (Gerçek Kişi / Marka Yasağı):**
  - Hiçbir ekran görüntüsünde gerçek futbolcu, ünlü veya ticari marka adı kullanılmaz.
  - Kurgusal ama doğal Türk isimleri ve semt sahaları kullanın:
    - **Oyuncular:** `Mert Kaya`, `Caner Yılmaz`, `Emre Demir`, `Burak Şahin`, `Oğuzhan Arslan`, `Tuna Aydın`
    - **Kulüpler:** `Çankaya Kartalları`, `Beşiktaş Yıldızları`, `Bostanlı Gücü`, `Boran FC`
    - **Saha:** Yerleşik veritabanındaki gerçek tesislerden biri (örn. `ODTÜ Mezunları Halı Saha` veya `Çankaya Spor Tesisleri`, Ankara — `7v7`)
- **Dil Paketleri:**
  - **TR Mağaza Vitrini (Birincil):** Türkçe arayüz + Türkçe üst başlıklar.
  - **EN Mağaza Vitrini (İkincil / Varsayılan):** İngilizce arayüz + İngilizce üst başlıklar.

---

## 2. 6 Ekranlık Mağaza Vitrin Akışı

Mağaza dönüşümünde ilk 3 ekran kullanıcı kararının %80'ini belirler; bu yüzden **değer önerisi en yüksek 3 ekran** en başa yerleştirilmiştir.

### Ekran 1 (Hero): 2D Taktik Saha & Maç Odası
- **Kaynak Ekran:** `mobile-app/app/match-room.tsx`
- **Gösterilecek Alan:** 2D yeşil halı saha dizilişi (`2-3-1`), dolu oyuncu slotları, yedek kulübesi rozeti ve üstte maç saati/saha özeti (`Ankara • 7v7 • 21:00`).
- **TR Başlık:** `Kadronu 2D Sahada Kur, Maça Hazır Ol`
- **TR Alt Başlık:** `Hazır dizilişler, çift kaptan modu ve yedekten otomatik terfi`
- **EN Başlık:** `Build Your 2D Tactical Lineup`
- **EN Alt Başlık:** `Switch formations, manage dual captains & auto-promote reserves`

### Ekran 2: Maç & Eksik Oyuncu / Kaleci Arama
- **Kaynak Ekran:** `mobile-app/app/(tabs)/search.tsx`
- **Gösterilecek Alan:** Şehir (`Ankara` / `İstanbul`), tarih, maç formatı (`7v7`), pozisyon çipleri (`KL`, `DF`, `OS`, `FV`) ve "1 Kaleci Eksik / Kaleci Ücretsiz" veya "2 Oyuncu Eksik" rozeti görünen aktif maç kartları.
- **TR Başlık:** `Eksik Oyuncu ve Kaleci Derdi Bitti`
- **TR Alt Başlık:** `Şehir, ilçe, tarih, mevki ve puan aralığına göre maç veya oyuncu bul`
- **EN Başlık:** `Fill Missing Players & Keepers Fast`
- **EN Alt Başlık:** `Filter matches and free agents by city, format, position & rating`

### Ekran 3: Komisyonsuz Ödeme & IBAN Defteri
- **Kaynak Ekran:** `mobile-app/app/match-room.tsx` (`MatchPaymentModal` açık hali)
- **Gösterilecek Alan:** Kaptan IBAN kopyalama kartı, kişi başı tutar, `Kaleciler Ücretsiz` etiketi ve oyuncuların durum rozetleri (`Ödendi`, `Onay Bekliyor`, `Sahada Nakit`).
- **TR Başlık:** `Kaptan IBAN & Saha Ücreti Tek Ekranda`
- **TR Alt Başlık:** `Komisyonsuz ödeme defteri, FAST IBAN kopyala ve kaleciler ücretsiz seçeneği`
- **EN Başlık:** `Commission-Free Match Fee Tracker`
- **EN Alt Başlık:** `One-tap IBAN copy, cash tracking & goalkeeper fee exemptions`

### Ekran 4: Maç Sonu Puanlama, MVP & 9:16 Hikaye Kartı
- **Kaynak Ekran:** `mobile-app/app/rate-match.tsx` (`MatchStoryModal` önizlemesi veya puanlama ekranı)
- **Gösterilecek Alan:** Maç skoru, 1–10 puan slider'ı, MVP tacı alan oyuncu ve 9:16 dikey hikaye kartı önizlemesi.
- **TR Başlık:** `Maçın MVP'sini Seç, Hikayede Paylaş`
- **TR Alt Başlık:** `1-10 oyuncu puanlama, oyun tarzı etiketleri ve 9:16 hikaye kartı`
- **EN Başlık:** `Vote Match MVP & Share Story Cards`
- **EN Alt Başlık:** `Rate teammates 1–10 and export 9:16 matchday cards`

### Ekran 5: Kulüpler, Lig Sıralaması & Meydan Okuma
- **Kaynak Ekran:** `mobile-app/app/(tabs)/clubs.tsx`
- **Gösterilecek Alan:** Şehir filtresi (`Ankara`, `İstanbul`, `İzmir`), `#1 / #2 / #3` sıralama rozetli kulüp kartları, galibiyet oranı ve `Meydan Oku` butonu.
- **TR Başlık:** `Kulübünü Kur, Rakip Takımlara Meydan Oku`
- **TR Alt Başlık:** `8 haneli davet kodu, kulüp sıralaması ve otomatik 7v7 maç odası`
- **EN Başlık:** `Create Your Club & Challenge Rivals`
- **EN Alt Başlık:** `Invite teammates by code, climb rankings & schedule 7v7 clashes`

### Ekran 6: Oyuncu Profili, Güvenilirlik Skoru & Rozetler
- **Kaynak Ekran:** `mobile-app/app/(tabs)/profile.tsx`
- **Gösterilecek Alan:** Genel puan (`/10`), `%100` Güvenilirlik skoru, 8 sezon istatistiği (Maç, Galibiyet, Gol, Asist, MVP) ve kazanılmış başarı rozetleri.
- **TR Başlık:** `İstatistiklerin, Rozetlerin ve Güvenilirlik Puanın`
- **TR Alt Başlık:** `Gol, asist, MVP, 10 başarı rozeti ve güvenilirlik karnesi`
- **EN Başlık:** `Track Stats, Badges & Reliability`
- **EN Alt Başlık:** `Follow goals, assists, MVP awards, 10 badges & attendance score`

---

## 3. Google Play Feature Graphic (1024 × 500 px) Brief'i

- **Boyut & Format:** `1024 × 500 px`, PNG veya yüksek kaliteli JPEG (şeffaflık yok).
- **Kompozisyon:**
  - **Sol Alan (%55):** `#01` Blok Monogram (`HİV`) logosu + büyük beyaz/neon tipografi:
    - TR: **`H.İ.V.`** / alt satır **`Halı Saha Maçının Yeni Adresi`** / 3 küçük pill: `Maç Bul` · `2D Taktik` · `IBAN Takibi`
    - EN: **`H.İ.V.`** / alt satır **`Organize Turf Football Like a Pro`** / 3 küçük pill: `Find Matches` · `2D Tactics` · `Fee Ledger`
  - **Sağ Alan (%45):** Hafif açılı (10°–12°) akıllı telefon çerçevesi içinde `Ekran 1` (2D Taktik Saha) arayüzü.
  - **Arka Plan:** `#0A0D10` koyu karbon zemin üzerinde sağ arkadan süzülen yumuşak `#8eff71` neon yeşil saha ışığı ve ince saha çizgisi dokusu.
- **Güvenli Alan Kuralı:** Google Play önizleme kırpmaları için tüm yazılar ve logo kenarlardan en az `64 px` içeride tutulmalıdır.

---

## 4. Çekim & Yayınlayıcı Kontrol Listesi

- [ ] Ekran çekimleri `dark-neon` tema açıkken ve gerçek cihaz/emülatör çözünürlüğünde (`1290×2796` iOS 6.7", `1080×2400` Android) alındı.
- [ ] Ekranlarda "Test", "Demo", "Lorem" veya gerçek futbolcu/ünlü ismi yok.
- [ ] Üst sistem çubuğu temiz (saat `21:00` veya `09:41`, tam pil, gereksiz bildirim ikonu yok).
- [ ] Metinler küçük ekranlarda bile taşmıyor; butonlar ve kart kenarlıkları net okunuyor.
- [ ] Yeni görseller `Projeler Sitesi/projeler/hiv/ekran/1.jpg–6.jpg` ve mağaza panellerine Yayınlayıcı tarafından aktarıldı.
