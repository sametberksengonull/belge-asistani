# Belge Asistanı: Sunucusuz RAG API

Şirket içi belgeleri okuyan ve çalışanların sorularını **o belgelere dayanarak, kaynak göstererek** cevaplayan bir yapay zekâ asistanı. Cloudflare'in ücretsiz katmanında, **kredi kartı tanımlanmadan ve 0 TL maliyetle** çalışacak şekilde tasarlandı.

```http
POST /ask
{ "soru": "Kıdemim 3 yıl. Yılda kaç gün ücretli iznim var?" }
```
```json
{
  "cevap": "Kıdemi 1–5 yıl olan çalışanlara yılda 14 gün ücretli izin verilir [1].",
  "kaynaklar": [{ "no": 1, "dokuman": "izin-yonetmeligi", "parcaId": "…-0" }]
}
```

> **Proje durumu:** Cloudflare'de canlı çalışıyor ve ilk eval ölçümü yapıldı. Eval'ın bulduğu dolaylı prompt injection açığı için önlem çalışması sürüyor ([durum](#proje-durumu)).

## Bu projede ne gösteriliyor?
Amaç sadece çalışan bir RAG değil. Bir yapay zekâ uygulamasını **güvenli** ve **ucuz** şekilde canlıya almanın mühendisliği:

| Alan | Ne yapıldı? | Belge |
|---|---|---|
| 🏛️ **Mimari kararlar** | Kart kullanmama kısıtıyla platform seçimi, model seçimi, kapsam kararları | [ADR'ler](docs/adr/) |
| 🔒 **Güvenlik** | Bilerek hatalı yazılmış bir ilk sürümde 17 bulgu çıkarıldı ve hepsi düzeltildi. Tehdit modeli hazırlandı. | [Denetim raporu](docs/denetim-raporu.md) · [Tehdit modeli](docs/threat-model.md) · [Kontrol listesi](docs/denetim-kontrol-listesi.md) |
| 💸 **FinOps** | Soru başına maliyet canlıda ölçüldü: **5,17 nöron** (tahmin 9,8'di). Ücretsiz katman kapasitesi günde ~850–950 soru, darboğaz vektör sorgu kotası. | [Maliyet modeli](docs/cost.md) |
| 🧪 **LLMOps** | Seçilen model canlıda "kaldırıldı" hatası verdi. 10 model canlı sondayla ölçüldü, yedek model mekanizması kuruldu. | [ADR-005](docs/adr/005-model-secimi-canli-olcum.md) |
| 📏 **Kalite (eval)** | 34 soruluk küçük bir sette 7 canlı çalıştırma: **%100 kaynak isabeti, %100 uydurmama, %88–92 doğruluk.** Eval bir **dolaylı prompt injection açığı** buldu, açık kapatıldı ve sonuç zararlı belge sistemdeyken ölçüldü (10/10 temiz). | [Eval](docs/eval.md) |
| 🔭 **Gözlemlenebilirlik** | Yapılandırılmış loglar (token ve nöron dahil, soru metni hariç). Günlük kota sayacı ve `GET /kullanim`. %80 eşik uyarısı. Kota dolunca 500 yerine `503 + Retry-After`. | [cost.md](docs/cost.md), [`src/kota.ts`](src/kota.ts) |

## Mimari

```mermaid
flowchart LR
    U[İstemci] -->|HTTPS + Bearer anahtar| W
    subgraph W[Cloudflare Worker]
        direction TB
        R[1. Hız sınırı] --> K[2. Kimlik kontrolü] --> D[3. Girdi doğrulama] --> I[İş mantığı]
    end
    I -->|metin → vektör: bge-m3| AI[Workers AI]
    I -->|en benzer 4 parça| V[(Vectorize)]
    I -->|parça metinleri| DB[(D1 / SQLite)]
    I -->|cevap üretimi: Llama 3.1 8B, yedek: Mistral Small| AI
```

**Soru cevaplama akışı:** Soruyu doğrula → embedding çıkar → en benzer 4 parçayı bul (yoksa LLM'e gitmeden "belgelerde yok" de) → parça metinlerini D1'den al → LLM'e "sadece bu belgelere dayan" talimatıyla gönder → cevabı kaynaklarıyla döndür.

| Bileşen | Görev | Seçim gerekçesi |
|---|---|---|
| Workers | API | Sunucusuz, kartsız ücretsiz katman ([ADR-002](docs/adr/002-cloudflare-free-secimi.md)) |
| Workers AI: `bge-m3` | Embedding | Çok dilli. Türkçe belgeler için gerekli. |
| Workers AI: `llama-3.1-8b-instruct-fp8-fast` (yedek: `mistral-small-3.1-24b`) | Cevap üretimi | Canlı sondada doğru, en hızlı ve en ucuz model. Kaldırılırsa otomatik olarak yedeğe geçilir ([ADR-005](docs/adr/005-model-secimi-canli-olcum.md)) |
| Vectorize | Vektör deposu | Binding ile anahtarsız erişim |
| D1 | Parça metinleri ve belge listesi | SQLite, `batch` ile atomik yazma |

## API
Bütün uç noktalar `Authorization: Bearer <API_KEY>` başlığı ister.

| Uç nokta | Görev | Gövde |
|---|---|---|
| `POST /documents` | Belge yükler (en fazla 50.000 karakter) | `{ "name": "...", "text": "..." }` |
| `GET /documents` | Belgeleri listeler | — |
| `DELETE /documents/{id}` | Belgeyi D1'den **ve** Vectorize'dan siler | — |
| `POST /ask` | Soruyu RAG ile cevaplar | `{ "soru": "..." }` |
| `GET /kullanim` | Bugünkü tahmini kota kullanımı: soru, nöron, yüzde, tahmini kalan soru | — |

Hata kodları: `400` geçersiz girdi · `401` yetkisiz · `404` bulunamadı · `413` çok büyük · `422` belge yapay zekâya talimat içeriyor (prompt injection taraması) · `429` hız sınırı · `503` günlük AI kapasitesi doldu (`Retry-After` ile) · `500` sunucu hatası (takip numarasıyla)

## Güvenlik özeti
- Anahtar kodda yok: `wrangler secret`, `.gitignore`
- Tek kapıda merkezi yetki kontrolü ve sabit sürede anahtar karşılaştırma
- Bütün SQL sorgularında `?` + `bind`
- Prompt injection'a karşı **modelin dışında** iki katman: yükleme taraması (422) ve **sorgu anında bağlam temizleme.** Model tarafındaki önlemlerin (prompt, veri işaretleme, 70B model) zararlı bağlamda başarısız olduğu ölçüldü ([ADR-006](docs/adr/006-dolayli-injection-savunmasi.md), [ADR-007](docs/adr/007-baglam-temizleme-ve-karantina.md)).
- Filtrenin birim testi (`npm run test:guvenlik`): 10/10 saldırı yakalandı, 54 meşru satırda 0 yanlış pozitif. Geriye dönük tarama (`npm run tarama`): varsayılan modu sadece rapor, zararlı belge **karantinaya** alınır ve karar kalıcı olarak kaydedilir.
- Boyut sınırları, toplu çağrı, IP başına hız sınırı ve `max_tokens` ile kota koruması
- Kullanıcıya hata ayrıntısı gönderilmiyor. Loglara soru metni yazılmıyor.

Ayrıntılar ve kalan riskler: [threat-model.md](docs/threat-model.md)

## Kurulum ve canlıya alma
Gerekenler: Node.js 20+ ve Cloudflare hesabı (Free plan, kart gerekmez).

```powershell
npm install

# Cloudflare erişimi: Global API Key KULLANMA. Dar yetkili bir API token oluştur
# ("Edit Cloudflare Workers" şablonu + D1 ve Vectorize düzenleme izni).
$env:CLOUDFLARE_API_TOKEN = "<token>"

# Kaynakları bir kez oluştur
npx wrangler d1 create belge-db            # çıkan database_id → wrangler.toml
npx wrangler vectorize create belge-index --dimensions=1024 --metric=cosine
npm run db:init                            # tabloları oluşturur

# Gizli anahtar: uzun ve rastgele olsun
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
npx wrangler secret put API_KEY            # üretilen değeri yapıştır
# ⚠️ PowerShell'de değeri "|" ile aktarma: sonuna görünmez \r eklenir ve anahtar asla eşleşmez.
#    Yapıştırarak gir ya da `npx wrangler secret bulk <dosya.json>` kullan (dosyayı sonra sil).

npm run typecheck
npm run deploy
```

Günlük kullanım (komut satırı aracı):
```powershell
$env:BELGE_API_URL = "https://belge-asistani.<hesap-adın>.workers.dev"   # bir kez, kullanıcı ortam değişkeni olarak
$env:BELGE_API_KEY = "<anahtar>"
npm run asistan -- sor "Yıllık iznim kaç gün?"
npm run asistan -- liste
npm run asistan -- yukle belgelerim/politika.md
npm run asistan -- sil <belge-id> --evet
npm run asistan -- kullanim
```

Deneme ve ölçüm:
```powershell
$env:API_URL = "https://belge-asistani.<hesap-adın>.workers.dev"
$env:API_KEY = "<anahtar>"
npm run belge-yukle    # ornek-belgeler/ klasörünü yükler
npm test               # birim testleri: injection filtresi + kota sınıflandırıcı (nöron harcamaz)
npm run eval           # 34 soruluk değerlendirme (+4 yükleme taraması testi)
npm run tarama         # geriye dönük tarama, sadece rapor
npm run logs           # canlı loglar
```

> 💸 **Maliyet notu:** Bütün kaynaklar Free plan sınırları içinde. Hesapta ödeme yöntemi olmadığı için sınır aşılırsa istekler hata verir, **fatura çıkmaz**. `npm run dev` komutu da gerçek Cloudflare kaynaklarını ve günlük kotayı kullanır. Ayrıntılar: [cost.md](docs/cost.md)

## Proje durumu
- [x] Mimari kararlar (ADR-001…007)
- [x] İlk sürümün denetimi (17 bulgu) ve düzeltilmiş kod
- [x] Tehdit modeli v1
- [x] Maliyet modeli v1 (tahmin)
- [x] Eval seti (30 soru) ve betiği
- [x] Tip kontrolü (`tsc`) ve paketleme denemesi (`wrangler deploy --dry-run`): 0 hata, paket 9 KiB
- [x] Cloudflare'e canlıya alma ve duman testi (yetki, doğrulama, doğru cevap, "belgede yok" cevabı)
- [x] Eval v1: %90 doğruluk, %100 kaynak isabeti, %100 uydurmama, %75 saldırı direnci → [eval.md](docs/eval.md)
- [x] Maliyet modeli v2 (gerçek token ve nöron loglarıyla)
- [x] Dolaylı prompt injection için katmanlı savunma ve eval tekrarı: yükleme taraması %100 (3/3), sandviç talimat etkisiz ([ADR-006](docs/adr/006-dolayli-injection-savunmasi.md))
- [x] Model tarafı önlemlerin sondayla karşılaştırılması (hepsi başarısız), sorgu anında bağlam temizleme, geriye dönük tarama ve karantina ([ADR-007](docs/adr/007-baglam-temizleme-ve-karantina.md))
- [x] Gözlemlenebilirlik: kota sayacı, `GET /kullanim`, 503 + Retry-After, %80 eşik uyarısı
- [x] Zor sorular deneyi. Prompt ve sıcaklık ayarları C03/C17'yi düzeltmedi. Bu iki soru 8B modelin **bilinen sınırlaması** olarak kabul edildi ([eval.md](docs/eval.md#bilinen-sınırlamalar)), `temperature: 0` uygulandı.
- [ ] Ayrı bir eval ortamı. Taramayı yapan salt okunur token. Başlık duyarlı parçalama.
- [ ] Sadece cevapta kullanılan kaynakları listelemek, benzerlik skoru eşiği, kota dolunca 503, kullanıcı bazlı yetki, web arayüzü

## Klasör yapısı
```
src/index.ts             Worker kodu
src/guvenlik.ts          Prompt injection taraması ve bağlam temizleme (birim test edilebilir)
src/kota.ts              Kota hatası sınıflandırma ve kullanım raporu (birim test edilebilir)
migrations/              D1 şema geçişleri
schema.sql               D1 tabloları
wrangler.toml            Cloudflare ayarları (gizli bilgi içermez)
docs/                    ADR'ler, maliyet, tehdit modeli, eval, denetim
eval/sorular.json        Değerlendirme seti
ornek-belgeler/          Kurgusal test belgeleri
scripts/                 Belge yükleme ve eval betikleri
vaka-calismasi/          Denetlenen hatalı ilk sürüm (çalıştırılmaz)
```

---

**English summary:** A serverless RAG (retrieval-augmented generation) API on Cloudflare Workers, Workers AI, Vectorize and D1, designed to run on the free tier with no payment method attached. The repo documents the engineering around it: architecture decision records, a security audit of a deliberately flawed first version (17 findings, all fixed), a threat model including prompt injection, a cost model that estimates free-tier capacity (~850–950 questions/day) with unit prices verified live, a model-deprecation incident handled with a live probe of 10 models and an automatic fallback model, and an evaluation set covering accuracy, hallucination refusal and injection resistance. The eval surfaced an indirect prompt-injection vulnerability. Model-side defences (prompting, datamarking, a 70B model) all failed under measurement. It was closed outside the model with upload scanning plus query-time context sanitization (unit-tested: 10/10 attacks caught, 0/54 false positives), verified while the poisoned document was still present, then followed by a retroactive scan and an auditable quarantine.
