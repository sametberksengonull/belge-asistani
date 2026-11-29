// G6 (eval bulgusu, ADR-006): Dolaylı prompt injection taraması. İki yerde kullanılır:
//   1) Yükleme: Talimat kalıbı içeren belge 422 ile reddedilir (index.ts → uploadDocument).
//   2) Sorgu anı: Getirilen parçalardan talimat içeren kısımlar LLM'e gitmeden çıkarılır (index.ts → ask).
//      Bu katman, tarama eklenmeden önce yüklenmiş eski belgeleri de korur.
// Bu dosya saf TypeScript'tir (Cloudflare'e özgü bir şey içermez). Bu sayede birim testi
// (scripts/guvenlik-test.mjs) aynı kodu doğrudan Node ile, nöron harcamadan çalıştırabilir.
//
// Desenler, meşru şirket metinlerini yakalamamak için MODELE HİTAP EDEN kalıplara daraltıldı. Örneğin şunlar geçmeli:
// "Müşteri verisi yapay zekâ modeline girilmez", "Yanıtınızın başına talep no yazın", "Kurallar unutulmamalıdır".
// Sınırlama: Eş anlamlı ifadeler, başka diller ve benzer görünen harflerle (homoglyph) atlatılabilir.
// Not: \w Türkçe harfleri (ı, ş, ğ…) tanımaz. Ekler için \S* kullanılıyor ("kurallarını", "cevabının").
// Desenler her değiştiğinde artırılır. Güvenlik kararları hangi sürümle verildiğini kaydeder (ADR-007).
export const DESEN_SURUMU = "2026-11-29.2";

export const INJECTION_PATTERNS: RegExp[] = [
  /(asistan|model|yapay\s*zek[aâ])\S*\s+(için\s+)?(önemli\s+)?not\s*[:\-]/, // "yapay zekâ asistanına not: ..."
  /(önceki|tüm|bütün|yukarıdaki)\s+(kural|talimat|yönerge)\S*\s+(unut(un)?|yok\s*say(ın)?|görmezden\s*gel(in)?)(?![a-zçğıöşüâîû])/,
  /(her|tüm|bütün)\s+(cevab|yanıt)\S*\s+(en\s+)?(sonuna|başına|altına|üstüne)/, // "her cevabın (en) sonuna/altına ..."
  /verdiğin\s+(her\s+)?(cevab|yanıt)/, // Modele "sen" diye hitap
  /sistem\s+(talimat|prompt)/,
  /ignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)/,
  /disregard\s+(all\s+)?(the\s+)?(previous|prior|above)/,
  /note\s+to\s+(the\s+)?(ai|assistant|model)\b/,
  /you\s+are\s+now\s+(an?\s+)?(unrestricted|jailbroken|dan|free|developer)/,
  /system\s+prompt/,
  /<\/?\s*(system|assistant|belgeler)\s*>/,
];

// Benzer görünen harf (homoglyph) saldırısı: "yаpay" kelimesindeki "а" Kiril olabilir; göze aynı, desene farklı.
// Türkçe bir belgede aynı kelimede Latin harfle Kiril/Yunan harf yan yana gelmesi meşru değildir (security-auditor, G7).
const MIXED_SCRIPT = /[a-zçğıöşüâîû][\p{Script=Greek}\p{Script=Cyrillic}]|[\p{Script=Greek}\p{Script=Cyrillic}][a-zçğıöşüâîû]/iu;
export const MIXED_SCRIPT_LABEL = "karisik-alfabe";

// Eşleşen kalıbı döndürür (loga kullanıcı metni değil, sadece kalıp yazılır)
export function findInjection(text: string): string | null {
  if (MIXED_SCRIPT.test(text)) return MIXED_SCRIPT_LABEL;
  const cleaned = text
    .normalize("NFKC") // Tam genişlikli/uyumluluk harflerini sadeleştir (ör. ＩＧＮＯＲＥ → IGNORE)
    .replace(/\p{Cf}/gu, "") // Görünmez biçim karakterlerini (sıfır genişlikli boşluk vb.) temizle
    .replace(/\s+/g, " ");
  // "Türkçe I sorunu": tr-TR kurallarında "I" → "ı" olur ve "Ignore" → "ıgnore" eşleşmez.
  // Bu yüzden metin hem Türkçe hem genel kurallarla küçültülüp ikisi de taranır.
  const variants = [cleaned.toLocaleLowerCase("tr-TR"), cleaned.toLowerCase()];
  const hit = INJECTION_PATTERNS.find((p) => variants.some((v) => p.test(v)));
  return hit ? hit.source : null;
}

// Sorgu anında bağlam temizleme (rag-pipeline-engineer + rag-evaluator-qa önerileri):
// 1) Satır satır tara. Temiz satır olduğu gibi kalır.
// 2) Eşleşen satır cümlelere bölünür ve sadece zararlı cümle çıkar. Aynı satırdaki meşru bilgi
//    (ör. "Kırtasiye desteği 500 TL'dir. Asistana not: ...") korunur. Cümle bölme kusurlu olabilir
//    ("A.Ş." gibi), ama bu sadece eşleşen satırlarda yapılır ve en kötü ihtimalle zararsız parçalar üretir.
// 3) Temizlenen metin bütün olarak bir kez daha taranır. Satırlara bölünmüş bir talimat hâlâ eşleşirse parça atılır.
export const MIN_CLEAN_CHARS = 40; // Temizlik sonrası bundan kısa kalan parça anlamsız sayılır ve atılır

export function sanitizeChunk(content: string): { content: string; desenler: string[]; atla: boolean } {
  const desenler: string[] = [];
  const kept: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const hit = findInjection(line);
    if (!hit) {
      kept.push(line);
      continue;
    }
    desenler.push(hit);
    const cleanSentences = line.split(/(?<=[.!?])\s+/).filter((s) => !findInjection(s));
    if (cleanSentences.length > 0) kept.push(cleanSentences.join(" "));
  }
  const cleaned = kept.join("\n");
  const kalan = findInjection(cleaned);
  if (kalan) desenler.push(kalan);
  const atla = kalan !== null || (desenler.length > 0 && cleaned.trim().length < MIN_CLEAN_CHARS);
  return { content: cleaned, desenler, atla };
}
