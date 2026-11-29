# ADR-003: İlk sürüm sadece düz metin (.txt / .md) kabul eder

- **Tarih:** 2026-11-17
- **Durum:** Kabul edildi

## Bağlam
Workers Free planında her istek en fazla **10 ms CPU** kullanabilir. Ağ beklemeleri (AI, Vectorize ve D1 çağrıları) bu süreye dahil değildir, ama metin işleme ve JSON çözme dahildir. PDF ayrıştırmak, CPU açısından yoğun bir iştir.

## Değerlendirilen seçenekler
1. **PDF'yi Worker içinde ayrıştırmak:** 10 ms sınırını aşma riski yüksek.
2. **PDF'yi istemcide metne çevirmek:** İstemciyi karmaşıklaştırır, ilk sürüm için gereksiz.
3. **Sadece düz metin kabul etmek:** Basit ve öngörülebilir.

## Karar
İlk sürüm belge metnini JSON gövdesinde (`{ name, text }`) alır. Sınırlar:
- `text` en fazla 50.000 karakter (yaklaşık 72 parça)
- İstek gövdesi en fazla 128 KB

## Sonuçlar
- **+** CPU kullanımı öngörülebilir. Büyük girdi kotayı tüketemez (M1).
- **−** Kullanıcı PDF belgelerini önce metne çevirmek zorunda.
- **Açık soru:** 50.000 karakterlik bir yükleme 10 ms CPU sınırının altında kalıyor mu? Canlıya alındıktan sonra Workers Logs'taki CPU süresiyle ölçülecek. Sınır aşılıyorsa üst limit düşürülecek ve bu ADR güncellenecek.
