# ADR-005: LLM modeli canlı ölçümle seçilir ve yedek modelle çalışılır

- **Tarih:** 2026-11-29
- **Durum:** Kabul edildi
- **Yerine geçtiği karar:** [ADR-004](004-llm-model-secimi.md)

## Bağlam
[ADR-004](004-llm-model-secimi.md) kapsamında `llama-3.1-8b-instruct-fp8` seçilmişti. İlk canlı istekte sistem `500` döndü. Takip numarasıyla (`ref`) loglarda bulunan hata şuydu:

```
AiError: 5028: @cf/meta/llama-3.1-8b-instruct-fp8 was deprecated on 2026-11-20
```

Bu kaldırma kararı Cloudflare'in changelog'unda ve model kataloğunda **yer almıyordu**. Katalog sayfası Ağustos 2026'dan kalmaydı. Sonuç: **Belgelere bakarak model seçmek güvenilir değil.**

## Yöntem: canlı model sondası
Geçici bir Worker, 10 aday modele aynı Türkçe RAG sorusunu sordu: "Kıdemim 3 yıl, kaç gün iznim var?" (doğru cevap: 14 gün). Sonda test bittikten sonra silindi.

| Model | Durum | Doğru mu? | Süre | Nöron (ölçülen)* |
|---|---|---|---|---|
| **llama-3.1-8b-instruct-fp8-fast** | Çalışıyor | ✅ | **0,4 sn** | **1,8** |
| mistral-small-3.1-24b-instruct | Çalışıyor | ✅ Kaynak gösterdi | 0,8 sn | 6,8 |
| llama-3.3-70b-instruct-fp8-fast | Çalışıyor | ✅ Kaynak gösterdi | 1,0 sn | 8,1 |
| gpt-oss-20b | Çalışıyor | ✅ (135 düşünme tokenı) | 1,7 sn | 7,7 |
| llama-4-scout-17b-16e-instruct | Çalışıyor | ✅ | 7,2 sn | 7,2 |
| llama-3.2-3b-instruct | Çalışıyor | ❌ "Belgelerde yok" dedi | 0,2 sn | 1,1 |
| granite-4.0-h-micro | Çalışıyor | ❌ "Belgelerde yok" dedi | 0,7 sn | 0,4 |
| gemma-4-26b-a4b-it | Çalışıyor | ❌ Boş cevap: düşünme tokenları 256 token bütçesini tüketti | 4,9 sn | 8,5 |
| glm-4.7-flash | Çalışıyor | ❌ Boş cevap: aynı sorun | 4,2 sn | 10,3 |
| qwen3-30b-a3b-fp8 | **2026-11-20'de kaldırılmış** | — | — | — |

\* ~170 tokenlık kısa bir test sorusu için. Ölçülen nöron değerleri, fiyat sayfasındaki birim fiyatlarla birebir tuttu.

**Gözlemler**
1. 3B ve daha küçük modeller, doğru bilgi önlerinde olmasına rağmen "yok" dedi. Türkçe kalite endişesi doğrulandı.
2. Düşünen (reasoning) modeller, kısıtlı token bütçesinde **boş cevap** verebiliyor. Hem maliyet hem kalite tuzağı.
3. Cloudflare her cevapta `usage.neurons` alanını döndürüyor. Bu sayede maliyet tahmin edilmek yerine **ölçülebiliyor.**

## Karar
1. **Birincil model:** `@cf/meta/llama-3.1-8b-instruct-fp8-fast`. Testte doğru, en hızlı ve en ucuz.
2. **Yedek model:** `@cf/mistralai/mistral-small-3.1-24b-instruct`. Farklı bir üreticinin modeli, bu yüzden kaldırılma riski birincilden bağımsız. Testte kaynak da gösterdi.
3. **Geçiş kuralı:** Sadece "model kaldırıldı / bulunamadı" hatasında (`5028`, `5007`) yedeğe geçilir. Diğer hatalar olduğu gibi yükselir. Yedek devreye girince `olay: "model_yedek"` uyarısı loglanır.
4. **Model değişikliği kuralı:** Yeni bir model belgelere bakılarak değil, **canlı sonda ve eval** ile seçilir.

## Sonuçlar
- **+** Birincil model kaldırılırsa servis kesintiye uğramaz (bugün yaşanan 500 hatası tekrar etmez).
- **+** Soru başına ~10 nöron, yani Free planda günde ~1.000 soruluk LLM kapasitesi ([cost.md](../cost.md)).
- **−** Birincil model katalogda listelenmiyor ve ailesi (Llama 3.1) kaldırılma sürecinde. Yakında yedeğe geçilmesi muhtemel.
- **−** Yedek model soru başına ~4 kat pahalı. Yedeğe geçilirse kapasite günde ~235 soruya düşer. `model_yedek` uyarısı görüldüğünde bu ADR güncellenmeli.
- **Ders:** Yönetilen AI servislerinde model yaşam döngüsü bir **işletim riskidir.** Bu risk belgeyle değil, izleme ve yedekle yönetilir.
