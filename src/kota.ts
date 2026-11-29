// Yol haritası 9 (gözlemlenebilirlik, cf-infra-architect tasarımı): Kota hatalarını tanıma ve günlük kullanım hesabı.
// Saf TypeScript. Birim testi: scripts/kota-test.mjs (nöron harcamaz).
//
// Kaynak: https://developers.cloudflare.com/workers-ai/platform/errors/
//   3036 (HTTP 429): Günlük 10.000 nöronluk ücretsiz pay bitti. 00:00 UTC'de sıfırlanır.
//   3040 (HTTP 429): Geçici kapasite yetersizliği.
// Vectorize ve D1 kota mesajları belgelerde yok (Doğrulanmadı). İlk gerçek olay logda görülünce eklenecek.
// "limit" gibi geniş bir eşleşme bilerek kullanılmadı, başka hataları da yakalardı.

export const DAILY_NEURON_LIMIT = 10_000; // Workers AI Free: günlük nöron
export const ESIK_ORANI = 0.8;            // Bu oran geçilince bir kez "kota_esik" uyarısı loglanır

export type KotaHatasi = { status: 503; mesaj: string; retryAfter: number };

// Bir sonraki 00:00 UTC'ye kaç saniye var (Retry-After başlığı için)
export function secondsUntilUtcMidnight(now: Date = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

// Hata bir kota/kapasite hatası mı? Değilse null döner (normal 500 akışına devam).
export function classifyQuotaError(err: unknown, now: Date = new Date()): KotaHatasi | null {
  const s = String(err);
  if (/\b3036\b/.test(s)) {
    return { status: 503, mesaj: "Günlük yapay zekâ kapasitesi doldu. Türkiye saatiyle 03:00'te yenilenir.", retryAfter: secondsUntilUtcMidnight(now) };
  }
  if (/\b3040\b/.test(s)) {
    return { status: 503, mesaj: "Şu anda yoğunluk var. Lütfen biraz sonra tekrar deneyin.", retryAfter: 30 };
  }
  return null;
}

// UTC gün anahtarı (kota UTC gününe göre sıfırlanır)
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

// GET /kullanim cevabı. "Tahmini" çünkü sadece bu uygulamanın LLM çağrıları sayılır;
// belge yükleme embedding'leri, panodaki denemeler ve başka Worker'lar aynı kotayı harcar ama burada görünmez.
export function usageReport(row: { soru: number; noron: number } | null, now: Date = new Date()) {
  const soru = row?.soru ?? 0;
  const noron = row?.noron ?? 0;
  const soruBasina = soru > 0 ? noron / soru : null;
  return {
    gunUtc: utcDay(now),
    soru,
    noron: Math.round(noron * 10) / 10,
    limit: DAILY_NEURON_LIMIT,
    yuzde: Math.round((noron / DAILY_NEURON_LIMIT) * 1000) / 10,
    tahminiKalanSoru: soruBasina ? Math.max(0, Math.floor((DAILY_NEURON_LIMIT - noron) / soruBasina)) : null,
    sifirlanmaSaniye: secondsUntilUtcMidnight(now),
    not: "Tahmini değer: Sadece bu uygulamanın LLM çağrıları sayılır. Gerçek hesap kullanımı daha yüksek olabilir.",
  };
}
