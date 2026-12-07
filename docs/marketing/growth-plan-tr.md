# H.İ.V. (Halısaha İhtiyacım Var) — Türkiye Odaklı 90 Günlük Büyüme Planı

> [!NOTE]
> **Konumlandırma Özeti:** Uygulama içinde varsayılan dil İngilizce (`en`) + tam Türkçe (`tr`) desteği hazırdır; ancak saha veritabanı doğrulaması ve operasyonel takip gereği **ilk 90 gün büyüme ve pazarlama stratejisi tamamen Türkiye pazarına odaklanmıştır**.

---

## 1. Stratejik Tez: Neden Hiper-Lokal Başlangıç?

Halı saha organizasyonu bir **yerel likidite (çift taraflı ağ)** işidir. Aynı anda 81 ile reklam çıkmak, her şehirde haftalık 1–2 maç görünmesine ve uygulamayı indiren oyuncunun boş ekran görüp 60 saniyede çıkmasına yol açar.

**H.İ.V.'in Mevcut Doğal Avantajı (`mobile-app/config/pitches.ts`):**
- Yerleşik veritabanında **Ankara'da 33**, **İstanbul'da 10**, **İzmir'de 5** olmak üzere **48 hazır tesis** tanımlı; ayrıca Admin panelinden (`/admin`) anında yeni saha eklenebiliyor.
- **Bu nedenle strateji iki katmanlı kurgulanır:**
  1. **Açık Pazar Yeri Odak İlleri (Likidite Kalesi):** İlk aşamada **Ankara** (33 hazır saha) birincil pilot şehir, **İstanbul ve İzmir** ise seçili yoğun semtlerle ikincil destek şehirlerdir.
  2. **Türkiye Geneli "Kendi Grubunu Yönet" Kullanımı (81 İl):** Henüz açık maç likiditesi olmayan şehirlerde bile bir kaptan kendi WhatsApp grubunu H.İ.V.'e taşıyarak özel saha adıyla maç kurabilir, IBAN takibi yapabilir ve tek tıkla "Haftaya Tekrarla" özelliğini kullanabilir.

---

## 2. Marka Adı ("H.İ.V.") & ASO Danışman Yönetimi

- **Risk:** "H.İ.V." kısaltması mağaza arama algoritmalarında ve ilk kez gören kullanıcılarda tıbbi terimle çağrışım yapma riski taşır.
- **Mağaza (ASO) Çözümü:**
  - Google Play ve App Store başlıklarında çıplak `H.İ.V.` yerine her zaman kategori ekli başlık kullanılır: **`H.İ.V. - Halı Saha & Maç Bul`** (EN: `H.İ.V. - Turf Pitch & Matches`).
  - Açıklamanın ilk cümlesinde açılım açıkça verilir: **`H.İ.V. (Halısaha İhtiyacım Var)`**.
  - App Store `keywords` alanında tıbbi kelimeler değil; yüksek hacimli yerel aramalar (`halısaha,kaleci,eksik,futbol,takım,kulüp,lig,mvp,puanlama,iban,organizasyon`) hedeflenir.
- **Sosyal Medya Avantajı (Dikkat Kancası):** Kısa videolarda *"H.İ.V. nedir?"* sorusu doğal bir durdurucu kanca (hook) olarak kullanılabilir; ardından *"Halısaha İhtiyacım Var — Türkiye'nin halı saha uygulaması"* açıklamasıyla akılda kalıcılık pozitif mizaha çevrilir.

---

## 3. Ana Büyüme Motoru: "1 Kaptanı Kazan, 14 Oyuncuyu Kazan"

Her halı saha grubunda sahayı arayan, kadroyu kuran, ekenlerin yerine adam bulan ve IBAN toplayan **1 fedakar organizatör (kaptan)** vardır. Ücretli reklamla tek tek oyuncu toplamak yerine kaptanı kazanmak **1 → 14 kaldıraç** yaratır:

| Kaptanın Gerçek Acısı | H.İ.V.'deki Somut Çözüm | Viral Tetikleyici |
| :--- | :--- | :--- |
| Son dakika "işim çıktı" iptalleri | Yedek kulübesi otomatik terfi + geç iptalde güvenilirlik puanı kesintisi | Oyuncular yerini kaybetmemek için uygulamadan çıkmak zorunda kalır |
| "Kim IBAN'a para attı?" takibi | Tek tıkla IBAN kopyala + "Ödedim" onayı + "Kaleciler Ücretsiz" ödeme defteri | Ödeme yapmak için gruptaki 13 kişi uygulamaya/web linkine girer |
| Her hafta aynı listeyi sıfırdan açmak | Tek dokunuşla **"Haftaya Tekrarla"** + WhatsApp'a tıklanabilir maç linki paylaşımı | Haftalık sabit maçlar WhatsApp'tan tamamen H.İ.V.'e taşınır |
| Maç sonu kimin iyi oynadığı tartışması | 1–10 puanlama, MVP oylaması & **9:16 Instagram Story kartı** | Paylaşılan Story kartları arkadaş çevrelerinden yeni indirme getirir |

> [!TIP]
> **Web Önizleme Avantajı (`https://hiv-halisaha.vercel.app/`):** Oyuncu henüz mobil uygulamayı indirmeden tarayıcı üzerinden de maç linkine ulaşıp sisteme girebildiği için WhatsApp grubundan gelen davette sürtünme düşer.

---

## 4. 90 Günlük Uygulama Yol Haritası (Sıfır / Düşük Bütçe)

### Faz 1: Kapalı Beta → Açık Yayın Tohumlama (Gün 1–30)
- **Hedef:** 15–25 düzenli haftalık ekip, **200–350 aktif oyuncu**, ilk 20+ gerçek mağaza yorumu (4.7+ puan).
- **Aksiyonlar:**
  1. Mevcut kapalı beta testçilerine özel WhatsApp/uygulama içi geri bildirim çağrısı yap; ilk haftasında 1 maç tamamlayanlardan mağaza yorumu iste.
  2. **Ankara Çekirdek Tohumlama:** Yerleşik veritabanındaki 33 Ankara sahasının en yoğun 5–10'unda düzenli oynayan arkadaş grupları ve üniversite takımlarıyla (ODTÜ, Bilkent, Hacettepe, Gazi, Ankara Üni.) birebir ekip kurulumu yap.
  3. **Kaleci Kancası:** Üniversite topluluklarında ve semt gruplarında *"Kaleci eksik olan maçları gör, kaleciler ücretsiz oyna"* mesajını öne çıkar (halı sahada en kıt kaynak kalecidir; kaleciyi çeken maçın oynanmasını garanti eder).

### Faz 2: Sosyal Medya & Saha İşletmesi Ortaklıkları (Gün 31–60)
- **Hedef:** **1.000+ kayıtlı oyuncu**, haftalık **30+ tamamlanan maç**, Story kartı paylaşımlarının başlaması.
- **Kısa Video İçerik Motoru (Instagram Reels / TikTok / YouTube Shorts — Haftada 3 video):**
  1. *"Maça 45 dakika kala 'trafik var gelemem' diyen arkadaş"* → Güvenilirlik puanı düşüşü skeci.
  2. *"Kaptan IBAN attı, Çarşamba oldu hala 4 kişi kayıp"* → Şeffaf Ödeme Defteri tanıtımı.
  3. *"Saat 22:00 maçına 21:15'te kaleci bulma stresi"* → Maç Arıyorum + Kaleci Ücretsiz.
  4. *"Halı sahada kendini Guardiola sanan kaptan"* → 2D Taktik Saha + taktiği rakipten gizleme.
  5. *"Maç bitmiş, kim MVP oldu kavgası"* → 1–10 puanlama + 9:16 hikaye kartı.
  6. *"Telefonunda H.İ.V. var mı?"* → Merak uyandıran kısa marka hikayesi ("Halısaha İhtiyacım Var").
- **Saha İşletmeleriyle Sıfır Maliyetli QR Afiş:**
  - Halı saha işletmecisi için **en büyük zarar iptal edilen maç saatidir** (2 kişi eksik kaldığı için iptal olan maç = boş saha).
  - Ankara'daki öncelikli halı saha kafelerine/gişelerine A4 QR afiş önerisi: *"Maça 1-2 kişi mi eksik? İptal etme! H.İ.V.'i aç, çevrendeki oyuncuyu ve kaleciyi dakikalar içinde bul."* (İşletmeden para istenmez, komisyon alınmaz; sadece maç iptalini önlediği için afiş asılması istenir).

### Faz 3: Kulüp Rekabeti & Şehir Genişlemesi (Gün 61–90)
- **Hedef:** **2.500+ oyuncu**, haftalık **75+ maç**, **İstanbul ve İzmir** likiditesinin açılması.
- **Aksiyonlar:**
  1. **Kulüp Ligleri & Sembolik Ödüller:** Ankara'da ayın en aktif / en yüksek puanlı kulübüne veya "En Güvenilir Ekip" unvanına küçük teşvikler (1 maçlık halı saha topu, yelek seti veya sembolik saha saati desteği).
  2. **İstanbul & İzmir Saha Genişlemesi:** İstanbul (Kadıköy, Beşiktaş, Ümraniye, Bakırköy, Ataşehir) ve İzmir (Bostanlı, Bornova, Buca, Balçova) için Admin paneline en popüler 20–25 tesisin eklenip semt bazlı kısa videoların yayınlanması.

---

## 5. Ölçüm ve Başarı Metrikleri (KPI)

| Metrik | Ne Ölçer? | 30. Gün Hedefi | 90. Gün Hedefi |
| :--- | :--- | :---: | :---: |
| **Kuzey Yıldızı:** Haftalık Tamamlanan Maç | En az 10+ katılımcılı gerçekleşen maç | 10+ maç / hafta | 75+ maç / hafta |
| **Kaptan → Oyuncu Kaldıracı (k-faktörü)** | 1 yeni organizatörün getirdiği oyuncu sayısı | 6+ oyuncu | 10+ oyuncu |
| **14 Günlük Tekrar Maç Oranı** | Bir maça giren oyuncunun 2 hafta içinde tekrar oynaması | %35+ | %50+ |
| **Mağaza Sayfa Dönüşümü (CVR)** | Mağaza sayfasını görenlerin indirme oranı | %25+ | %30+ |
| **Maç Sonu Puanlama Tamamlama** | Biten maçlarda oylamaya katılan oyuncu oranı | %40+ | %55+ |

---

## 6. Diğer Sohbetlere Pazarlama Devir Notları

- **Yayınlayıcı Sohbetine:**
  - `store-metadata.json` içindeki TR ve EN mağaza metinlerini Google Play, App Store, Huawei AppGallery ve `hq.mjs gonder` özetine senkronize et.
  - Açık yayın öncesi `docs/marketing/screenshot-brief.md` rehberine göre mevcut eski `ekran/1–4.jpg` görsellerini v1.0.3 ekranlarıyla yenile.
- **Geliştirici Sohbetine (Büyüme Etkisi Yüksek Gelecek Öneriler — Kaynak Koda Dokunulmadı):**
  1. **Cihaz Push Bildirimleri (`BACKLOG.md` P2):** Büyüme ve geri dönüşü (retention) en çok artıracak özellik *"Yakınında acil kaleci aranıyor"*, *"Yedekten asıl kadroya alındın"* ve *"Maçına 2 saat kaldı"* anlık bildirimleridir.
  2. **İstanbul & İzmir Hazır Saha Listesi:** Açık yayının 2. ayında İstanbul ve İzmir'in en bilinen 20–25'er tesisinin Admin paneli üzerinden veritabanına eklenmesi arama kalabalığını ciddi oranda artıracaktır.
