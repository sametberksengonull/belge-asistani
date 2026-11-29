# Vaka çalışması: Hatalı ilk sürüm

> ⚠️ **Bu klasördeki kod bilerek hatalı yazılmıştır.** Canlıya alınmaz, çalıştırılmaz. İçindeki API anahtarı gerçek değildir.

## Senaryo
Bir stajyer, şirketin Türkçe iç yönetmeliklerini sorgulamak için bir RAG asistanı yazmış. Kod "çalışıyor" ve bir hafta sonra canlıya çıkacak. Canlıya çıkmadan önce bir güvenlik, maliyet ve mimari denetimi yapıldı.

## Dosyalar
- [`hatali-surum/index.ts`](hatali-surum/index.ts): Denetlenen kod
- [`hatali-surum/wrangler.toml`](hatali-surum/wrangler.toml): Anahtarın açıkta durduğu ayar dosyası
- [`hatali-surum/schema.sql`](hatali-surum/schema.sql): Veritabanı tabloları

## Sonuç
- **17 bulgu:** 3 kritik, 5 yüksek, 7 orta, 2 düşük → [Denetim raporu](../docs/denetim-raporu.md)
- **Kullanılan yöntem:** [Denetim kontrol listesi](../docs/denetim-kontrol-listesi.md)
- **Düzeltilmiş hâli:** Projenin asıl kodu [`src/index.ts`](../src/index.ts)

İki sürümü yan yana karşılaştırmak için VS Code'da `hatali-surum/index.ts` ve `src/index.ts` dosyalarını seç → sağ tık → **Seçilenleri Karşılaştır**.
