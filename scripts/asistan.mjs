// Belge Asistanı komut satırı aracı. API'yi kolayca kullanmak için.
//
//   npm run asistan -- sor "Yıllık iznim kaç gün?"
//   npm run asistan -- liste
//   npm run asistan -- yukle notlarim/ders-notu.md ["Görünen ad"]
//   npm run asistan -- sil <belge-id> --evet
//   npm run asistan -- kullanim
//
// Adres ve anahtar ortam değişkenlerinden okunur (koda ya da komuta yazılmaz):
//   BELGE_API_URL (ya da API_URL), BELGE_API_KEY (ya da API_KEY)

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";

const URL_ = process.env.BELGE_API_URL ?? process.env.API_URL;
const KEY = process.env.BELGE_API_KEY ?? process.env.API_KEY;
const [komut, ...args] = process.argv.slice(2);

const YARDIM = `Kullanım:
  npm run asistan -- sor "<soru>"            Belgelere soru sor
  npm run asistan -- liste                   Yüklü belgeleri listele
  npm run asistan -- yukle <dosya> ["ad"]    .md veya .txt belge yükle (en fazla 50.000 karakter)
  npm run asistan -- sil <belge-id> --evet   Belgeyi sil (geri alınamaz)
  npm run asistan -- kullanim                Bugünkü tahmini kota kullanımı`;

if (!komut || komut === "yardim" || komut === "--help") {
  console.log(YARDIM);
  process.exit(0);
}
if (!URL_ || !KEY) {
  console.error("BELGE_API_URL ve BELGE_API_KEY ortam değişkenleri bulunamadı. Yeni bir terminal açmayı deneyin.");
  process.exit(1);
}

// HTTP durum kodlarını anlaşılır Türkçe mesajlara çevir
async function istek(yol, { method = "GET", body } = {}) {
  const res = await fetch(`${URL_}${yol}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const veri = await res.json().catch(() => ({}));
  if (res.ok) return veri;
  const mesajlar = {
    401: "Yetkisiz: API anahtarı yanlış ya da eksik.",
    404: "Bulunamadı: Belge kimliğini ya da komutu kontrol edin.",
    413: `Çok büyük: ${veri.hata ?? ""}`,
    422: `Reddedildi: ${veri.hata ?? ""} (prompt injection taraması)`,
    429: "Hız sınırı: Dakikada en fazla 20 istek. Bir dakika bekleyin.",
    503: `${veri.hata ?? "Kapasite doldu."} (Tekrar deneme: ${Math.round(Number(res.headers.get("Retry-After") ?? 0) / 60)} dakika sonra)`,
  };
  console.error(`❌ ${mesajlar[res.status] ?? `Hata ${res.status}: ${veri.hata ?? ""}${veri.ref ? ` (takip no: ${veri.ref})` : ""}`}`);
  process.exit(1);
}

if (komut === "sor") {
  const soru = args.join(" ").trim();
  if (!soru) { console.error('Soru yazın: npm run asistan -- sor "Yıllık iznim kaç gün?"'); process.exit(1); }
  const v = await istek("/ask", { method: "POST", body: { soru } });
  console.log(`\n💬 ${v.cevap}\n`);
  if (v.kaynaklar?.length) console.log("Kaynaklar:\n" + v.kaynaklar.map((k) => `  [${k.no}] ${k.dokuman}`).join("\n"));
} else if (komut === "liste") {
  const belgeler = await istek("/documents");
  if (!belgeler.length) console.log("Henüz belge yok.");
  for (const d of belgeler) console.log(`${d.durum === "aktif" ? "🟢" : "🔒"} ${d.name.padEnd(32)} ${String(d.chunk_count).padStart(3)} parça  ${d.created_at}  ${d.id}`);
} else if (komut === "yukle") {
  const [dosya, ad] = args;
  if (!dosya || ![".md", ".txt"].includes(extname(dosya).toLowerCase())) { console.error("Bir .md veya .txt dosyası verin."); process.exit(1); }
  const text = await readFile(dosya, "utf8");
  const v = await istek("/documents", { method: "POST", body: { name: ad ?? basename(dosya, extname(dosya)), text } });
  console.log(`✅ Yüklendi: ${v.parcaSayisi} parça, kimlik ${v.id}`);
  console.log("⏳ Belge 2–3 dakika içinde aranabilir hâle gelir (vektörler eşzamansız işleniyor).");
} else if (komut === "sil") {
  const [id] = args;
  if (!id) { console.error("Belge kimliği verin (npm run asistan -- liste)."); process.exit(1); }
  if (!args.includes("--evet")) { console.error("Silme geri alınamaz. Onaylamak için sonuna --evet ekleyin."); process.exit(1); }
  await istek(`/documents/${id}`, { method: "DELETE" });
  console.log(`🗑️ Silindi: ${id}`);
} else if (komut === "kullanim") {
  const k = await istek("/kullanim");
  console.log(`Bugün (UTC ${k.gunUtc}): ${k.soru} soru, ${k.noron} nöron | kota kullanımı: %${k.yuzde}`);
  if (k.tahminiKalanSoru !== null) console.log(`Tahmini kalan: ~${k.tahminiKalanSoru} soru`);
  console.log(`Sıfırlanmaya: ${Math.floor(k.sifirlanmaSaniye / 3600)} sa ${Math.floor((k.sifirlanmaSaniye % 3600) / 60)} dk`);
  console.log(`Not: ${k.not}`);
} else {
  console.error(`Bilinmeyen komut: ${komut}\n\n${YARDIM}`);
  process.exit(1);
}
