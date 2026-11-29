# Maliyet Modeli v2: Ücretsiz katman günde ne kadar yük kaldırır?

> **Durum:** **Ölçüme dayanıyor.** Birim fiyatlar `usage.neurons` ile doğrulandı ([ADR-005](adr/005-model-secimi-canli-olcum.md)). Soru başına token ve nöron miktarları, 2026-11-29'daki 30 soruluk eval çalıştırmasının loglarından ölçüldü ([eval.md](eval.md)).

## Sonuç (özet)
- **Aylık maliyet: 0 TL.** Hesapta ödeme yöntemi yok, bu yüzden fatura çıkması teknik olarak mümkün değil.
- **Ölçülen maliyet: soru başına 5,17 nöron.** Tahmin 9,8'di. Fark, cevapların tahmin edilenden çok daha kısa olmasından geliyor.
- **Pratik kapasite: günde ~850–950 soru.**
- **Darboğaz: Vectorize'ın aylık sorgu kotası (~940 soru/gün).** LLM nöron kotası artık uzak bir ikinci: ~1.900 soru/gün.
- **Risk:** Yedek modele geçilirse ([ADR-005](adr/005-model-secimi-canli-olcum.md)) LLM kapasitesi günde ~300 soruya düşer ve darboğaz LLM'e kayar.

## Varsayımlar ve ölçümler
| Kalem | v1 tahmini | **v2 ölçümü (30 soru)** |
|---|---|---|
| Soru başına LLM girdisi | ~1.100 token | **1.052** (en az 905, en fazla 1.148) |
| Soru başına LLM çıktısı | ~150 token | **24** (en az 7, en fazla 112) |
| Soru başına nöron | ~9,8 | **5,17** (en az 4,16, en fazla 8,16) |
| Uçtan uca süre | — | **1.042 ms** ortalama |
| Saklanan parça sayısı | 1.000–4.000 | 6 (3 örnek belge) |

**Ders:** Girdi tahmini isabetliydi (%4 sapma). Çıktı ise 6 kat fazla tahmin edilmişti. RAG cevapları kısa ve maliyetin **~%90'ı girdiden** geliyor. Bu yüzden en etkili tasarruf kolu `TOP_K` ve parça boyutu.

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

→ v1 tahminiyle günde ~1.000 soru. En kötü durumda ~445, yedek modelle ~235.

**v2 ölçümü:** 30 soruda ortalama **5,17 nöron** → günde **~1.930 soru**. Yedek modelle (1.052 × 31.876 / 1M + 24 × 50.488 / 1M ≈ 34,7 nöron) ~290 soru.

**Fiyat doğrulaması (kısa test sorusu, 181 girdi + 30 çıktı tokenı):** 1,79 nöron. Hesap: 181 × 4.119 / 1M + 30 × 34.868 / 1M = 1,79 ✓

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
| Workers CPU | 10 ms / istek | **Ölçüldü:** Panelde son 24 saatin ortanca değeri **4 ms** (311 istek), yani sınırın %40'ı. Tam boy belge yüklemesi (50.000 karakter) ayrıca ölçülecek ([ADR-003](adr/003-ilk-surum-txt-md.md)). |
| D1 okuma | 5M satır / gün | Soru başına ~10 satır |
| D1 yazma | 100.000 satır / gün | Tam boy belge başına ~150 satır (indeks dahil) |
| D1 sorgu / istek | 50 | `db.batch()` tek sorgu sayılır. Yükleme başına 1 batch. |
| **Alt çağrı / istek** | **50 (Workers AI çağrıları dahil)** | `/ask` ~6 (embedding, Vectorize, D1 ×3, LLM). **Ölçüldü:** Tek istekte 51. AI çağrısında `Too many subrequests` hatası alındı. Belgede "Cloudflare servisleri için 1.000" yazıyor, ama Workers AI bu 1.000'e girmiyor. |
| Workers Logs | 200.000 olay / gün | **Ölçüldü (panel):** Soru başına ~3 olay (Cloudflare istek kaydı, bizim `istek` logumuz ve `llm` logumuz). Bu hızla günde ~66.000 soru kaldırır, darboğaz değil. Belge kimlikleri URL'de otomatik olarak gizleniyor (`REDACTED`). Soru metni tasarım gereği loglanmıyor. |

## Sınır aşılırsa ne olur? (kartsız Free plan)
| Servis | Davranış | Ne zaman düzelir? |
|---|---|---|
| Workers AI | İstekler hata verir | Her gün 00:00 UTC'de (Türkiye saatiyle 03:00) |
| Workers istekleri | Error 1027 | Her gün 00:00 UTC |
| D1 | Sorgular hata verir, veri korunur | Her gün 00:00 UTC |
| Vectorize | Sorgular hata verir (aylık kota) | Ay başında |

**Hiçbir durumda fatura çıkmaz.** Bedeli kullanılabilirlik.

## Kota izleme (yol haritası 9, uygulandı)
- **Kota dolunca 503:** Workers AI `3036` (günlük kota) ve `3040` (geçici kapasite) hataları tanınıyor. Kullanıcıya `503` ve bir `Retry-After` başlığı dönüyor: 3036'da bir sonraki 00:00 UTC'ye kalan süre, 3040'ta 30 saniye. Kaynak: [Workers AI hataları](https://developers.cloudflare.com/workers-ai/platform/errors/). Vectorize ve D1 kota mesajları belgelerde yok, ilk gerçek olayda eklenecek.
- **Günlük sayaç:** Her LLM cevabındaki `usage.neurons`, D1'deki `kullanim` tablosuna tek bir SQL ifadesiyle eklenir. Bu iş arka planda (`ctx.waitUntil`) yapılır, cevabı geciktirmez. Sayaç kotaya ulaşmışsa AI'ya hiç gidilmez.
- **`GET /kullanim`:** Bugünkü soru sayısı, nöron, yüzde ve tahmini kalan soru. Yetki kapısının arkasında.
- **%80 eşiği:** Bir kez `olay: "kota_esik"` uyarısı loglanır. Free planda ücretsiz bir bildirim kanalı yok.
- **Neden D1 sayacı:** Analytics Engine ve GraphQL, token'a `Account Analytics Read` izni ekleyip Worker'a bir sır daha koymayı gerektirirdi (cf-infra-architect değerlendirmesi). D1 sayacı **yeni izin gerektirmiyor** ve kotanın %1'inden azını kullanıyor.
- ⚠️ **Sayaç bir tahmindir:** Belge yükleme embedding'leri, panodaki denemeler ve geçici sonda Worker'ları da aynı hesap kotasını harcar, ama sayaçta görünmez.

## Karşılaştırma: Ücretli plana geçilseydi?
Ölçülen soru başına ~5,17 nöron × $0,011 / 1.000 nöron ≈ **$0,00006 / soru**. Yani 10.000 soru yaklaşık **$0,6** tutar (v1 tahminiyle $1'dı). Kartsız çalışma kararının bedeli para değil, **kapasite tavanı**.

## Güncellenmesi gerekenler
- [x] Rate Limiting binding'i Free planda kabul edildi (2026-11-29 deploy).
- [x] Birim fiyatlar canlı ölçümle doğrulandı (`usage.neurons`).
- [ ] 1 Aralık 2026'da Workers Logs'un fiyatlandırması değişiyor. cf-infra-architect'e göre Free planda yeni sınır günde 0,5 GB ve saklama 7 gün olacak. Sınır dolunca yeni log yazılmaz (doğrulanacak).
- [x] Gerçek token ve nöron loglarıyla v2 tablosu hazırlandı (2026-11-29 eval).

## Kaynaklar
- [Workers AI fiyatlandırma](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Vectorize fiyatlandırma](https://developers.cloudflare.com/vectorize/platform/pricing/)
- [Workers sınırları](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 sınırları](https://developers.cloudflare.com/d1/platform/limits/)
- [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
