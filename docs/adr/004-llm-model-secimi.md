# ADR-004: LLM modeli olarak `llama-3.1-8b-instruct-fp8`

- **Tarih:** 2026-11-29
- **Durum:** ~~Kabul edildi~~ → **Yerini aldı:** [ADR-005](005-model-secimi-canli-olcum.md)

> ⚠️ Seçilen model ilk canlı istekte `5028: deprecated on 2026-11-20` hatası verdi. Bu kaldırma kararı belgelerde yoktu. Karar, canlı ölçüme dayanan ADR-005 ile değiştirildi.

## Bağlam
İlk taslakta `@cf/meta/llama-3.1-8b-instruct` kullanılmıştı. Cloudflare bu modeli **30 Mayıs 2026'da kullanımdan kaldırdı** (Workers AI changelog, 2026-05-08). Bu yüzden yeni bir model seçmek gerekti.

Seçim ölçütleri:
1. Model kullanımdan kalkmamış ve **model kataloğunda** listeleniyor olmalı.
2. Soru başına maliyet (nöron) düşük olmalı, çünkü Free planın günlük sınırı 10.000 nöron.
3. Türkçe anlayıp yazabilmeli.
4. RAG trafiği **girdi ağırlıklı** (~1.100 girdi tokenı, ~150 çıktı tokenı). Bu yüzden girdi fiyatı daha belirleyici.

## Değerlendirilen seçenekler
Fiyatlar Workers AI fiyat sayfasından (Kasım 2026). Soru başına maliyet şu varsayımla hesaplandı: 1.100 girdi + 150 çıktı tokenı.

| Model | Nöron / 1M girdi | Nöron / 1M çıktı | ≈ Nöron / soru | ≈ Soru / gün | Not |
|---|---|---|---|---|---|
| llama-3.1-8b-instruct-fp8-fast | 4.119 | 34.868 | 9,8 | ~1.000 | Fiyat sayfasında var, **katalogda yok** (model sayfası 404) |
| qwen3-30b-a3b-fp8 | 4.625 | 30.475 | 9,7 | ~1.000* | Düşünen model |
| llama-3.2-3b-instruct | 4.625 | 30.475 | 9,7 | ~1.000 | 3B parametre, Türkçede zayıf olma riski yüksek |
| **llama-3.1-8b-instruct-fp8** | **13.778** | **26.128** | **19,1** | **~520** | **Katalogda güncel** |
| llama-4-scout-17b-16e-instruct | 24.545 | 77.273 | 38,6 | ~260 | Daha güçlü ama 2 kat pahalı |

\* Qwen3 bir "düşünen" (reasoning) model. Görünmeyen düşünme tokenları çıktı maliyetini öngörülemez biçimde artırabilir.

## Karar
`@cf/meta/llama-3.1-8b-instruct-fp8` kullanılacak. Gerekçeler:
- Katalogda güncel olarak listeleniyor. Kullanımdan kalkmış ya da belirsiz durumdaki modellerden kaçınılıyor.
- Önceki modelle aynı aileden olduğu için prompt yapısı değişmiyor.
- 8B parametre, 3B modellere göre Türkçede daha güvenli bir başlangıç noktası.

## Sonuçlar
- **+** Free planda günde yaklaşık 520 soruya kadar LLM maliyeti karşılanıyor ([cost.md](../cost.md)).
- **−** En ucuz seçeneğin yaklaşık **2 katı** maliyetli. Kartsız planda bunun bedeli para değil, kapasite.
- **Denenecek iyileştirme:** Canlıya alındıktan sonra `-fp8-fast` model adı bir deneme isteğiyle sınanacak. Çalışırsa ve eval sonucu düşmezse ona geçilecek. Kapasite ~2 katına çıkar ve bu ADR "Yerini aldı" olur.
- **Doğrulama planı:** [eval.md](../eval.md) testinde doğruluk %80'in altında kalırsa daha güçlü bir model (ör. llama-4-scout) denenecek.
- **Ders:** Yönetilen AI servislerinde modeller kullanımdan kalkabilir, fiyat sayfası ile katalog birbirini tutmayabilir. Model adı kodda tek bir sabitte (`LLM_MODEL`) tutuluyor, böylece değişiklik tek satırla yapılabiliyor.
