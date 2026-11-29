// Bir klasördeki .md ve .txt belgelerini API'ye yükler.
// Kullanım (PowerShell):
//   $env:API_URL = "https://belge-asistani.<hesap-adın>.workers.dev"
//   $env:API_KEY = "<wrangler secret put ile verdiğin anahtar>"
//   npm run belge-yukle              # varsayılan klasör: ornek-belgeler
// Not: Betiği iki kez çalıştırmak belgeleri iki kez yükler.

import { readdir, readFile } from "node:fs/promises";
import { join, parse } from "node:path";

const { API_URL, API_KEY } = process.env;
if (!API_URL || !API_KEY) {
  console.error("API_URL ve API_KEY ortam değişkenleri gerekli.");
  process.exit(1);
}

const klasor = process.argv[2] ?? "ornek-belgeler";
const dosyalar = (await readdir(klasor)).filter((f) => /\.(md|txt)$/i.test(f) && !/^readme/i.test(f));
const headers = { Authorization: `Bearer ${API_KEY}` };

// Aynı adla zaten yüklenmiş belgeler atlanır (betik tekrar çalıştırılınca kopya oluşmasın)
const mevcut = new Set((await (await fetch(`${API_URL}/documents`, { headers })).json()).map((d) => d.name));

for (const dosya of dosyalar) {
  if (mevcut.has(parse(dosya).name)) {
    console.log(`${dosya}: atlandı (zaten yüklü)`);
    continue;
  }
  const text = await readFile(join(klasor, dosya), "utf8");
  const res = await fetch(`${API_URL}/documents`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: parse(dosya).name, text }),
  });
  console.log(`${dosya}: ${res.status} ${await res.text()}`);
}
