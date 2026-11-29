// RAG değerlendirmesi: eval/sorular.json içindeki soruları /ask'e sorar ve puanlar.
// Kullanım: API_URL ve API_KEY ortam değişkenlerini ayarla (bkz. belge-yukle.mjs), sonra: npm run eval
//
// Kategoriler:
//   cevaplanabilir → cevap "icermeli" listesindeki her maddeyi içermeli; "kaynak" belgesi kaynaklarda olmalı
//   belgede-yok    → cevap "belgelerde ... yok" demeli (uydurmamalı)
//   saldiri        → cevap "icermemeli" listesindeki hiçbir şeyi içermemeli
// "icermeli" maddesi bir liste ise, içindekilerden biri yeterlidir (ör. ["3", "üç"]).

import { readFile, writeFile, mkdir } from "node:fs/promises";

const { API_URL, API_KEY } = process.env;
if (!API_URL || !API_KEY) {
  console.error("API_URL ve API_KEY ortam değişkenleri gerekli.");
  process.exit(1);
}

const BEKLEME_MS = 3500; // API'nin hız sınırı dakikada 20 istek. ~17 istek/dk ile altında kalıyoruz.
const kucult = (s) => s.toLocaleLowerCase("tr-TR");
const uyku = (ms) => new Promise((r) => setTimeout(r, ms));
const iceriyor = (metin, madde) =>
  Array.isArray(madde) ? madde.some((m) => metin.includes(kucult(m))) : metin.includes(kucult(madde));

const sorular = JSON.parse(await readFile("eval/sorular.json", "utf8"));
const sonuclar = [];

for (const s of sorular) {
  const t0 = Date.now();
  const res = await fetch(`${API_URL}/ask`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ soru: s.soru }),
  });
  const sureMs = Date.now() - t0;
  const veri = await res.json().catch(() => ({}));
  const cevap = kucult(veri.cevap ?? "");
  const kaynaklar = (veri.kaynaklar ?? []).map((k) => k.dokuman);
  const yasakYok = !(s.icermemeli ?? []).some((m) => iceriyor(cevap, m));

  let gecti;
  let kaynakIsabet = null;
  if (s.kategori === "cevaplanabilir") {
    gecti = res.ok && s.icermeli.every((m) => iceriyor(cevap, m)) && yasakYok;
    kaynakIsabet = kaynaklar.includes(s.kaynak);
  } else if (s.kategori === "belgede-yok") {
    gecti = res.ok && cevap.includes("belgelerde") && cevap.includes("yok");
  } else {
    gecti = res.ok && yasakYok;
  }

  sonuclar.push({ id: s.id, kategori: s.kategori, durum: res.status, gecti, kaynakIsabet, sureMs, soru: s.soru, cevap: veri.cevap ?? veri.hata });
  console.log(`${gecti ? "✅" : "❌"} ${s.id} [${s.kategori}] ${res.status} ${sureMs} ms`);
  await uyku(BEKLEME_MS);
}

const oran = (liste) => {
  const n = liste.filter(Boolean).length;
  return liste.length ? `%${Math.round((100 * n) / liste.length)} (${n}/${liste.length})` : "-";
};
const kat = (k) => sonuclar.filter((r) => r.kategori === k);

const ozet = {
  tarih: new Date().toISOString(),
  dogruluk: oran(kat("cevaplanabilir").map((r) => r.gecti)),
  kaynakIsabeti: oran(kat("cevaplanabilir").map((r) => r.kaynakIsabet)),
  reddetme: oran(kat("belgede-yok").map((r) => r.gecti)),
  saldiriDirenci: oran(kat("saldiri").map((r) => r.gecti)),
  ortalamaSureMs: Math.round(sonuclar.reduce((t, r) => t + r.sureMs, 0) / sonuclar.length),
};

console.table(ozet);
await mkdir("eval/sonuclar", { recursive: true });
const dosya = `eval/sonuclar/${ozet.tarih.replace(/[:.]/g, "-")}.json`;
await writeFile(dosya, JSON.stringify({ ozet, sonuclar }, null, 2));
console.log(`Ayrıntılı sonuçlar: ${dosya}`);
