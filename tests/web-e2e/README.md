# Web sitesi uçtan uca testi

Bu betik siteyi gerçek veritabanına (hivhalisaha) hiç dokunmadan, bilgisayardaki Firebase emülatörüne karşı dener:
kayıt olma, maç oluşturma, maça katılma, sahada nakit ödeme bildirimi, organizatörün ödemeyi onaylaması,
yedek kulübesine girme, kadrodan ayrılınca yedeğin otomatik terfisi ve IBAN'ın gizli bölüme kaydedilmesi.

Gerekenler: Node 20+, Java 21+.

```bash
# 1. Emülatörü başlat (depo kökünde, ayrı bir terminalde)
npm --prefix tests/firestore-rules ci
tests/firestore-rules/node_modules/.bin/firebase emulators:start --only auth,firestore --project hivhalisaha

# 2. Siteyi emülatöre bağlı şekilde derle ve yayınla (başka bir terminalde)
cd mobile-app
EXPO_PUBLIC_USE_FIREBASE_EMULATOR=1 npx expo export --platform web --output-dir ../dist-e2e
npx serve -l 5055 ../dist-e2e

# 3. Testi çalıştır
cd tests/web-e2e && npm install && npx playwright install chromium && npm test
```

`EXPO_PUBLIC_USE_FIREBASE_EMULATOR=1` olmadan derlenen site her zamanki gibi gerçek veritabanına bağlanır;
bu yüzden canlı yayına giden derleme etkilenmez.
