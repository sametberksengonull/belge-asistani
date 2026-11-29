// Kota hatası sınıflandırıcısının birim testi. Gerçek kotayı (10.000 nöron) doldurmadan doğrular.
// Kullanım: npm run test:kota

import { classifyQuotaError, secondsUntilUtcMidnight, usageReport, utcDay, DAILY_NEURON_LIMIT } from "../src/kota.ts";

let hata = 0;
const yaz = (ok, metin) => { if (!ok) hata++; console.log(`${ok ? "✅" : "❌"} ${metin}`); };
const now = new Date("2026-11-29T21:30:00Z"); // 00:00 UTC'ye 2,5 saat = 9000 saniye var

// Hata biçimi, canlıda görülen 5028 olayıyla aynı: "AiError: <kod>: <mesaj>"
const k1 = classifyQuotaError(new Error("AiError: 3036: You have used up your daily free allocation of 10,000 neurons."), now);
yaz(k1?.status === 503 && k1.retryAfter === 9000, `3036 → 503, Retry-After ${k1?.retryAfter} sn (beklenen 9000)`);

const k2 = classifyQuotaError("AiError: 3040: Capacity temporarily exceeded, please try again.", now);
yaz(k2?.status === 503 && k2.retryAfter === 30, "3040 → 503, Retry-After 30 sn");

yaz(classifyQuotaError(new Error("AiError: 5028: model was deprecated"), now) === null, "5028 (model kaldırıldı) kota hatası sayılmaz");
yaz(classifyQuotaError(new Error("D1_ERROR: no such column: durum"), now) === null, "Alakasız D1 hatası kota sayılmaz");
yaz(classifyQuotaError(new Error("Request id 130361 failed"), now) === null, "İçinde 3036 geçen ama farklı sayı (130361) kota sayılmaz");

yaz(secondsUntilUtcMidnight(new Date("2026-11-29T23:59:59.500Z")) === 1, "Gece yarısına yarım saniye kala Retry-After en az 1");
yaz(utcDay(new Date("2026-11-29T23:30:00Z")) === "2026-11-29" && utcDay(new Date("2026-11-30T00:00:00Z")) === "2026-11-30", "Gün anahtarı UTC'ye göre (Türkiye saatine göre değil)");

const r = usageReport({ soru: 100, noron: 500 }, now);
yaz(r.yuzde === 5 && r.tahminiKalanSoru === 1900, `Rapor: %${r.yuzde}, tahmini kalan ${r.tahminiKalanSoru} soru (beklenen %5, 1900)`);
const bos = usageReport(null, now);
yaz(bos.soru === 0 && bos.tahminiKalanSoru === null && bos.limit === DAILY_NEURON_LIMIT, "Bugün hiç soru yokken rapor bozulmuyor");
const dolu = usageReport({ soru: 2000, noron: 10_500 }, now);
yaz(dolu.tahminiKalanSoru === 0, "Kota aşılınca tahmini kalan 0 (negatif değil)");

console.log(`\n${hata === 0 ? "BAŞARILI" : `BAŞARISIZ: ${hata} hata`}`);
process.exit(hata === 0 ? 0 : 1);
