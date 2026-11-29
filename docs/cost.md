# Maliyet Modeli v1.1: Ücretsiz katman günde ne kadar yük kaldırır?

> **Durum:** Birim fiyatlar **canlı ölçümle doğrulandı.** Cloudflare her cevapta harcanan nöron miktarını (`usage.neurons`) döndürüyor ve ölçülen değerler fiyat sayfasıyla birebir tuttu ([ADR-005](adr/005-model-secimi-canli-olcum.md)). Soru başına token sayıları ise hâlâ varsayım. Bunlar `olay: "llm"` logundaki `noron` alanıyla ölçülerek **v2**'de güncellenecek.

## Sonuç (özet)
- **Aylık maliyet: 0 TL.** Hesapta ödeme yöntemi yok, bu yüzden fatura çıkması teknik olarak mümkün değil.
- **Pratik kapasite: günde ~850–950 soru.**
- **Darboğaz: Vectorize'ın aylık sorgu kotası.** LLM nöron kotası (~1.000 soru/gün) hemen arkasından geliyor.
- **Risk:** Yedek modele geçilirse ([ADR-005](adr/005-model-secimi-canli-olcum.md)) kapasite günde **~235 soruya** düşer.

## Varsayımlar
| Varsayım | Değer | Nasıl doğrulanacak? |
|---|---|---|
| Türkçede karakter/token oranı | ~3,5 | `olay: "llm"` logundaki `girdiToken` |
| Soru başına LLM girdisi | ~1.100 token (sistem talimatı + 4 parça × 800 karakter + soru) | Aynı log |
| Soru başına LLM çıktısı | ~150 token (ortalama), en fazla 512 | `ciktiToken` |
| Saklanan parça sayısı | 1.000–4.000 (şu an 6) | `npx wrangler vectorize info belge-index` |

## Servis servis hesap

### 1. Workers AI: günlük 10.000 nöron
Birincil model: `llama-3.1-8b-instruct-fp8-fast` (girdi 4.119, çıktı 34.868 nöron / 1M token). Embedding: `bge-m3` (1.075 nöron / 1M token).

| İşlem | Hesap | Nöron |
|---|---|---|
| Soru: embedding | 20 token × 1.075 / 1M | ~0,02 |
| Soru: LLM girdisi | 1.100 × 4.119 / 1M | ~4,5 |
| Soru: LLM çıktısı | 150 × 34.868 / 1M | ~5,2 |
| **Soru başına toplam** | | **~9,8** |
| En kötü durum (512 çıktı tokenı) | 4,5 + 17,9 | ~22,4 |
| Yedek modelle (mistral-small-3.1-24b) | 1.100 × 31.876 / 1M + 150 × 50.488 / 1M | ~42,6 |
| En büyük belgeyi yükleme (50.000 karakter, örtüşmeyle ~16.300 token) | 16.300 × 1.075 / 1M | ~17,5 |

→ Birincil modelle günde **~1.000 soru**. En kötü durumda ~445, yedek modelle ~235.

**Canlı ölçüm (kısa test sorusu, 181 girdi + 30 çıktı tokenı):** 1,79 nöron. Hesap: 181 × 4.119 / 1M + 30 × 34.868 / 1M = 1,79 ✓

### 2. Vectorize: ayda 30M sorgulanan boyut, toplam 5M saklanan boyut
Cloudflare'in formülü: `sorgulanan boyut = (aylık sorgu sayısı + saklanan vektör sayısı) × boyut`

- **Saklama:** 5.000.000 / 1.024 = en fazla **~4.880 parça** (~3,4 milyon karakter, yaklaşık 68 tam boy belge).
- **Sorgu (1.000 parça saklıyken):** (S + 1.000) × 1.024 ≤ 30M → S ≤ 28.300/ay → **~940 soru/gün**
- **Sorgu (4.000 parça saklıyken):** S ≤ 25.300/ay → **~840 soru/gün**

**Gözlem:** Yeni yüklenen vektörlerin aranabilir hâle gelmesi canlıda **~2,5 dakika** sürdü (eşzamansız işleme).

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
Soru başına ~9,8 nöron × $0,011 / 1.000 nöron ≈ **$0,0001 / soru**. Yani 10.000 soru yaklaşık $1 tutar. Kartsız çalışma kararının bedeli para değil, **kapasite tavanı**.

## Güncellenmesi gerekenler
- [x] Rate Limiting binding'i Free planda kabul edildi (2026-11-29 deploy).
- [x] Birim fiyatlar canlı ölçümle doğrulandı (`usage.neurons`).
- [ ] 1 Aralık 2026'da Workers Logs'un fiyatlandırması değişiyor. Free plandaki yeni sınırı kontrol et.
- [ ] Gerçek token ve nöron loglarıyla v2 tablosunu hazırla (eval çalıştırmasından sonra).

## Kaynaklar
- [Workers AI fiyatlandırma](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Vectorize fiyatlandırma](https://developers.cloudflare.com/vectorize/platform/pricing/)
- [Workers sınırları](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 sınırları](https://developers.cloudflare.com/d1/platform/limits/)
- [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
