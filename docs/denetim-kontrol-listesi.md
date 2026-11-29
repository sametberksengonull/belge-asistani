# Hata Ayıklama Yollarım: Kod Denetimi Kontrol Listesi

Bir yapay zekâ uygulamasını (özellikle sunucusuz RAG API'lerini) canlıya almadan önce koda sorduğum sorular. Kodu baştan sona okumuyorum. Her madde için ilgili yeri arayıp buluyor ve aynı soruyu soruyorum.

| # | Mercek | Soru | Nereye bakarım? |
|---|---|---|---|
| 1 | **Veri: boyut** | Çok büyükse AI haklarını tüketir ve sistemi durdurur. Boyut sınırı var mı? | `request.json`, `request.text` |
| 2 | **Veri: doğruluk** | Türü doğru mu? Boş mu? Biçimi doğru mu? | Girdinin okunduğu satırlar |
| 3 | **Veri: yol** | Nereye gidiyor (SQL, prompt, döngü)? En kötü girdi ne yapar? | Değişken adını arayıp her durağı takip et |
| 4 | **Sırlar** | Anahtar kodda ya da ayar dosyasında açıkta mı? | `KEY`, `SECRET`, `TOKEN`, `[vars]` |
| 5 | **Kapılar** | Her uç noktada yetki kontrolü var mı? | Uç nokta sayısı = yetki kontrolü sayısı mı? |
| 6 | **Para musluğu** | AI çağrısı döngünün içinde mi? Kaç kez çalışıyor? Sınırı var mı? | `AI.run`, `upsert`, `for` |
| 7 | **Hafıza** | Önemli bilgi RAM'de mi (kaybolur), veritabanında mı? | Dosyanın başındaki `let` değişkenleri |
| 8 | **Silme** | Bir şey silinince her yerden siliniyor mu (D1 + Vectorize)? | `DELETE` blokları |
| 9 | **Hata anı** | Hata olunca kullanıcıya iç ayrıntı gidiyor mu? | `catch` blokları |

## Önem derecesi nasıl verilir?
**Önem = Etki × Kolaylık.** Ne kadar zarar verir, ve yapmak ne kadar kolay?

| Derece | Anlamı |
|---|---|
| Kritik | Dışarıdan biri şu an ciddi zarar verebilir |
| Yüksek | Saldırgan gerekmeden sistem bozulur ya da veri kaybolur |
| Orta | Kalite düşer, maliyet artar |
| Düşük | Küçük kusur |

## Uygulandığı yer
Bu liste, bilerek hatalı yazılmış ilk sürümün denetiminde kullanıldı ([`vaka-calismasi/`](../vaka-calismasi/)). 17 bulgunun hepsi düzeltildi: [Denetim raporu](denetim-raporu.md). Düzeltilmiş kod: [`src/index.ts`](../src/index.ts).
