# Maliyet Modeli v1: Ücretsiz katman günde ne kadar yük kaldırır?

> **Durum:** Tahmin (v1). Sayılar Cloudflare'in Kasım 2026 fiyat sayfalarına ve aşağıdaki varsayımlara dayanıyor. Canlıya alındıktan sonra Workers Logs'taki gerçek token sayılarıyla (`olay: "llm"` logu) **v2** hazırlanacak.

## Sonuç (özet)
- **Aylık maliyet: 0 TL.** Hesapta ödeme yöntemi yok, bu yüzden fatura çıkması teknik olarak mümkün değil.
- **Pratik kapasite: günde ~520 soru.**
- **Darboğaz: Workers AI'ın günlük nöron kotası.** Hemen arkasından Vectorize'ın aylık sorgu kotası geliyor (~850–940 soru/gün). Daha ucuz bir model kullanılırsa ([ADR-004](adr/004-llm-model-secimi.md)) darboğaz Vectorize'a kayar.

## Varsayımlar
| Varsayım | Değer | Nasıl doğrulanacak? |
|---|---|---|
| Türkçede karakter/token oranı | ~3,5 | `olay: "llm"` logundaki `girdiToken` |
| Soru başına LLM girdisi | ~1.100 token (sistem talimatı + 4 parça × 800 karakter + soru) | Aynı log |
| Soru başına LLM çıktısı | ~150 token (ortalama), en fazla 512 | `ciktiToken` |
| Saklanan parça sayısı | 1.000–4.000 | `GET /documents` → `chunk_count` toplamı |

## Servis servis hesap

### 1. Workers AI: günlük 10.000 nöron
Model: `llama-3.1-8b-instruct-fp8` (girdi 13.778, çıktı 26.128 nöron / 1M token). Embedding: `bge-m3` (1.075 nöron / 1M token).

| İşlem | Hesap | Nöron |
|---|---|---|
| Soru: embedding | 20 token × 1.075 / 1M | ~0,02 |
| Soru: LLM girdisi | 1.100 × 13.778 / 1M | ~15,2 |
| Soru: LLM çıktısı | 150 × 26.128 / 1M | ~3,9 |
| **Soru başına toplam** | | **~19,1** |
| En kötü durum (512 çıktı tokenı) | 15,2 + 13,4 | ~28,6 |
| En büyük belgeyi yükleme (50.000 karakter, örtüşmeyle ~16.300 token) | 16.300 × 1.075 / 1M | ~17,5 |

→ Günde **~520 soru** (ortalama), en kötü durumda **~350 soru**. Bir belge yüklemenin maliyeti yaklaşık tek bir soru kadar.

**Gözlem:** Maliyetin ~%80'i LLM **girdisinden** geliyor. Bu yüzden en etkili tasarruf yolları şunlar: `TOP_K` değerini düşürmek, parça boyutunu küçültmek ya da girdi fiyatı düşük bir model kullanmak. Hepsi kaliteyi etkileyebileceği için eval ile ölçülmeli.

### 2. Vectorize: ayda 30M sorgulanan boyut, toplam 5M saklanan boyut
Cloudflare'in formülü: `sorgulanan boyut = (aylık sorgu sayısı + saklanan vektör sayısı) × boyut`

- **Saklama:** 5.000.000 / 1.024 = en fazla **~4.880 parça** (~3,4 milyon karakter, yaklaşık 68 tam boy belge).
- **Sorgu (1.000 parça saklıyken):** (S + 1.000) × 1.024 ≤ 30M → S ≤ 28.300/ay → **~940 soru/gün**
- **Sorgu (4.000 parça saklıyken):** S ≤ 25.300/ay → **~840 soru/gün**

### 3. Diğerleri (darboğaz değil)
| Servis | Ücretsiz sınır | Bizim kullanımımız |
|---|---|---|
| Workers istekleri | 100.000 / gün | Soru başına 1 istek |
| Workers CPU | 10 ms / istek | Büyük yüklemelerde ölçülecek ([ADR-003](adr/003-ilk-surum-txt-md.md)) |
| D1 okuma | 5M satır / gün | Soru başına ~10 satır |
| D1 yazma | 100.000 satır / gün | Tam boy belge başına ~150 satır (indeks dahil) |
| D1 sorgu / istek | 50 | `db.batch()` tek sorgu sayılır. Yükleme başına 1 batch. |
| Workers Logs | 200.000 / gün | Soru başına 2 log satırı |

## Sınır aşılırsa ne olur? (kartsız Free plan)
| Servis | Davranış | Ne zaman düzelir? |
|---|---|---|
| Workers AI | İstekler hata verir | Her gün 00:00 UTC'de (Türkiye saatiyle 03:00) |
| Workers istekleri | Error 1027 | Her gün 00:00 UTC |
| D1 | Sorgular hata verir, veri korunur | Her gün 00:00 UTC |
| Vectorize | Sorgular hata verir (aylık kota) | Ay başında |

**Hiçbir durumda fatura çıkmaz.** Bedeli kullanılabilirlik: Kota dolduğunda API kullanıcıya `500 Sunucu hatası` döner.
**İyileştirme fikri:** Kota hatalarını tanıyıp kullanıcıya `503` ve "günlük kapasite doldu" mesajı döndürmek.

## Karşılaştırma: Ücretli plana geçilseydi?
Soru başına ~19,1 nöron × $0,011 / 1.000 nöron ≈ **$0,0002 / soru**. Yani 10.000 soru yaklaşık $2 tutar. Kartsız çalışma kararının bedeli para değil, **kapasite tavanı**.

## Güncellenmesi gerekenler
- [ ] Rate Limiting binding'inin Free planda kullanılabildiğini deploy sırasında doğrula.
- [ ] `-fp8-fast` model adını dene. Çalışırsa kapasite ~1.000 soru/gün olur ([ADR-004](adr/004-llm-model-secimi.md)).
- [ ] 1 Aralık 2026'da Workers Logs'un fiyatlandırması değişiyor. Free plandaki yeni sınırı kontrol et.
- [ ] Gerçek token sayılarıyla v2 tablosunu hazırla.

## Kaynaklar
- [Workers AI fiyatlandırma](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Vectorize fiyatlandırma](https://developers.cloudflare.com/vectorize/platform/pricing/)
- [Workers sınırları](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 sınırları](https://developers.cloudflare.com/d1/platform/limits/)
- [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
