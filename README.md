# H.İ.V. Halısaha

Halısaha maçı kurma, maça katılma, kulüp ve puanlama uygulaması.

| Klasör | Ne |
|---|---|
| `mobile-app/` | Expo (React Native) uygulaması. iOS, Android ve web sitesi (`/`) buradan çıkar. |
| `src/` | Yönetim paneli (Vite + React), sitede `/admin` adresinde. |
| `firestore.rules` | Veritabanı güvenlik kuralları. |
| `tests/firestore-rules/` | Güvenlik kurallarının otomatik testleri (Firestore emülatörüyle). |
| `tests/web-e2e/` | Web sitesini emülatöre karşı uçtan uca deneyen betik. |
| `docs/CLAUDE-CALISMA-GUNLUGU.md` | Claude'un yaptığı işler ve kalan adımlar. |

## Sık kullanılan komutlar

```bash
npm install                 # kök ve mobile-app bağımlılıkları
npm run dev                 # admin paneli (yerel)
cd mobile-app && npx expo start   # mobil uygulama (yerel)
npm run build               # Vercel'in çalıştırdığı birleşik derleme -> dist/
npm run test:rules          # güvenlik kuralı testleri (Java 21+ gerekir)
```

`main` dalına gönderilen her değişiklik Vercel'de otomatik yayına çıkar. Güvenlik kuralları ise
Vercel ile değil, `firebase deploy --only firestore:rules` komutuyla ayrıca yayınlanır.

Ayrıntılı proje kuralları: `AGENTS.md`, güncel durum: `STATE.md`, yapılacaklar: `BACKLOG.md`.
