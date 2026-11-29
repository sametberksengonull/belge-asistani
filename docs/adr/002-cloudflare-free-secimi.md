# ADR-002: Bulut platformu olarak Cloudflare (Free plan)

- **Tarih:** 2026-11-17
- **Durum:** Kabul edildi
- **Yerine geçtiği karar:** [ADR-001](001-gcp-secimi.md)

## Bağlam
Sert kısıtlar:
1. **Kredi kartı yok.** Hiçbir ödeme yöntemi tanımlanmayacak.
2. **Sıfır fatura riski.** Ücretsiz sınır aşılırsa fatura çıkmamalı.
3. Embedding, LLM ve vektör veritabanı gerekli. Türkçe belgeler kullanılacak.

## Değerlendirilen seçenekler

| Seçenek | Kart gerekir mi? | AI servisleri | Neden elendi / seçildi |
|---|---|---|---|
| GCP | Evet | Var | Kısıt 1'i ihlal ediyor ([ADR-001](001-gcp-secimi.md)) |
| AWS | Evet | Var | Kısıt 1'i ihlal ediyor. Ayrıca bazı vektör veritabanı seçenekleri boştayken bile ücret yazıyor (maliyet tuzağı). |
| Azure for Students | Hayır | Kısıtlı | Öğrenci aboneliklerinde AI model erişimi sıklıkla politika ile engelleniyor |
| **Cloudflare Free** | **Hayır** | **Var** | Workers, Workers AI, Vectorize ve D1 tek platformda, kartsız |

## Karar
Cloudflare Free planı kullanılacak:
- **Workers:** API
- **Workers AI:** `bge-m3` ile embedding, Llama ile cevap üretimi ([ADR-004](004-llm-model-secimi.md))
- **Vectorize:** Vektör deposu
- **D1:** Parça metinleri ve belge listesi

Servislere **binding** ile erişilir. Kodda erişim anahtarı yoktur.

## Sonuçlar
**Kazandıklarımız**
- **Fatura riski sıfır.** Ödeme yöntemi tanımlı olmadığı için ücretsiz sınır aşılınca istekler hata verir, fatura çıkmaz.
- Tek platform, tek hesap, tek yetki modeli.
- Binding sayesinde servis anahtarı yönetimi gerekmiyor.

**Bedeli**
- **İstek başına 10 ms CPU sınırı.** Ağır işler (PDF ayrıştırma gibi) yapılamıyor. Bkz. [ADR-003](003-ilk-surum-txt-md.md).
- **Kota dolunca servis durur.** Fatura riskinin bedeli kullanılabilirlik. Sınırlar [cost.md](../cost.md) dosyasında hesaplandı.
- **Platforma bağımlılık.** Binding'ler Cloudflare'e özgü. Başka bir platforma taşınmak için veri erişim katmanının yeniden yazılması gerekir.
- **Küçük, açık ağırlıklı modeller.** Kalite, büyük ticari modellerin altında kalabilir. Bu [eval.md](../eval.md) ile ölçülecek.
