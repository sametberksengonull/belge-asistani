# ADR-001: Bulut platformu olarak Google Cloud (GCP)

- **Tarih:** 2026-11-17
- **Durum:** ~~Kabul edildi~~ → **Yerini aldı:** [ADR-002](002-cloudflare-free-secimi.md)

## Bağlam
Proje, şirket içi belgeler üzerinde soru cevaplayan sunucusuz bir RAG asistanı. Bir bulut platformu seçmek gerekiyordu. İlk değerlendirmede iş ilanlarında en sık geçen platformlara (AWS, GCP, Azure) bakıldı.

## Karar
GCP seçildi (Cloud Run + Vertex AI). Gerekçe: Hazır embedding ve LLM servisleri, sunucusuz çalıştırma ortamı ve yeni hesaplara verilen deneme kredisi.

## Sonuçlar
Hesap açma aşamasında GCP, deneme kredisi için bile **kredi kartı** istedi. Projenin temel kısıtı "kart bilgisi verilmeyecek" olduğu için karar uygulanamadı. Karar [ADR-002](002-cloudflare-free-secimi.md) ile değiştirildi.

**Öğrenilen:** Platform seçmeden önce **sert kısıtları** (bütçe, ödeme yöntemi, hukuki şartlar) listelemek gerekir. Bu karar teknik açıdan yanlış değildi, ama bir kısıtı gözden kaçırmıştı.
