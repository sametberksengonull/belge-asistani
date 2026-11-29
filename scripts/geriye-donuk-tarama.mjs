// Geriye dönük tarama (ADR-007): D1'deki MEVCUT belgeleri güncel injection desenleriyle tarar.
// Yeni bir filtre eklendiğinde, filtreden önce yüklenmiş veri de taranmalıdır.
//
// Kullanım (CLOUDFLARE_API_TOKEN ve CLOUDFLARE_ACCOUNT_ID ortamda olmalı):
//   npm run tarama                                                    → SADECE RAPOR (varsayılan, hiçbir şey değişmez)
//   npm run tarama -- --karantina <docId> --veren <ad> --gerekce "..." → Onaylı karantina
//
// Tasarım (security-auditor önerileri):
// - API'ye admin uç noktası eklenmedi: İnternete açık yeni bir kapı olurdu. Bu betik yerelde, dar yetkili token ile çalışır.
// - Desenler Worker ile AYNI modülden gelir (src/guvenlik.ts), iki kopya birbirinden ayrışamaz.
// - Çıktıda belge içeriği yok, sadece kimlik, ad ve desen var.
// - Karantina = durum 'karantina' + vektörler silinir + kalıcı karar kaydı. Metin D1'de kalır, yani geri alınabilir.

import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findInjection, sanitizeChunk, DESEN_SURUMU } from "../src/guvenlik.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OVERLAP = 100; // src/index.ts → CHUNK_OVERLAP ile aynı olmalı
const wrangler = (args) => execSync(`npx wrangler ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function sql(query) {
  // --remote ŞART: Unutulursa boş yerel veritabanı taranır ve sonuç yanlışlıkla "temiz" çıkar.
  const out = wrangler(`d1 execute belge-db --remote --json --command "${query}"`);
  return JSON.parse(out)[0].results;
}

function sqlFile(statements) {
  const dir = mkdtempSync(join(tmpdir(), "tarama-"));
  const file = join(dir, "q.sql");
  try {
    writeFileSync(file, statements);
    wrangler(`d1 execute belge-db --remote --file="${file}"`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const esc = (s) => String(s).replace(/'/g, "''");

// 1. Tara
const rows = sql("SELECT c.id, c.doc_id, c.content, d.name, d.durum FROM chunks c JOIN documents d ON d.id = c.doc_id");
const docs = new Map();
for (const r of rows) {
  const d = docs.get(r.doc_id) ?? { name: r.name, durum: r.durum, parcalar: [] };
  d.parcalar.push({ no: Number(r.id.slice(r.id.lastIndexOf("-") + 1)), content: r.content, id: r.id });
  docs.set(r.doc_id, d);
}

const bulgular = [];
for (const [docId, d] of docs) {
  // Parçalar SAYISAL sırayla birleştirilir ("-10" metin olarak "-2"den önce gelir). Örtüşme çıkarılır.
  d.parcalar.sort((a, b) => a.no - b.no);
  const tamMetin = d.parcalar.map((p, i) => (i === 0 ? p.content : p.content.slice(OVERLAP))).join("");
  const desenler = new Set();
  const belgeDeseni = findInjection(`${d.name}\n${tamMetin}`);
  if (belgeDeseni) desenler.add(belgeDeseni);
  for (const p of d.parcalar) for (const x of sanitizeChunk(p.content).desenler) desenler.add(x);
  if (desenler.size > 0) bulgular.push({ docId, ad: d.name, durum: d.durum, parcalar: d.parcalar.map((p) => p.id), desenler: [...desenler] });
}

const aktifSupheli = bulgular.filter((b) => b.durum === "aktif").length;
console.log(`Desen sürümü ${DESEN_SURUMU} | taranan belge: ${docs.size} | şüpheli: ${bulgular.length} (aktif: ${aktifSupheli}, karantinada: ${bulgular.length - aktifSupheli})`);
for (const b of bulgular) console.log(`⚠️  ${b.docId} | ${b.ad} | durum=${b.durum} | ${b.desenler.join(" ; ")}`);

// 2. İsteğe bağlı: onaylı karantina
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const hedef = arg("--karantina");
if (!hedef) {
  console.log("\nSadece rapor modu. Hiçbir şey değiştirilmedi.");
  process.exit(0);
}

const veren = arg("--veren");
const gerekce = arg("--gerekce");
const b = bulgular.find((x) => x.docId === hedef);
if (!UUID.test(hedef) || !b) throw new Error("Karantina için taramada şüpheli çıkan geçerli bir belge kimliği gerekli.");
if (!veren || !gerekce) throw new Error("--veren ve --gerekce zorunlu: Kararın sahibi ve gerekçesi kaydedilmeli.");
if (b.durum === "karantina") { console.log("Belge zaten karantinada."); process.exit(0); }

// Önce kalıcı kayıt ve durum (tek dosya, sırayla); sonra vektörler.
sqlFile(
  `UPDATE documents SET durum = 'karantina' WHERE id = '${esc(hedef)}';\n` +
  `INSERT INTO guvenlik_kararlari (doc_id, desenler, desen_surumu, karar, karar_veren, gerekce) VALUES ` +
  `('${esc(hedef)}', '${esc(JSON.stringify(b.desenler))}', '${esc(DESEN_SURUMU)}', 'karantina', '${esc(veren)}', '${esc(gerekce)}');\n`,
);
wrangler(`vectorize delete-vectors belge-index --ids ${b.parcalar.join(" ")}`);
console.log(`\n🔒 Karantinaya alındı: ${hedef} (${b.parcalar.length} vektör silindi, metin D1'de saklandı, karar kaydedildi)`);
