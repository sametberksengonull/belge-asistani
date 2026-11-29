-- ADR-007: Karantina ve kalıcı güvenlik karar kaydı (security-auditor önerisi)
-- Uygulama: npx wrangler d1 execute belge-db --remote --file=migrations/0002_karantina.sql

-- aktif | karantina. Karantinadaki belge /ask cevaplarına giremez, vektörleri silinir, D1'deki metni kalır (geri alınabilir).
ALTER TABLE documents ADD COLUMN durum TEXT NOT NULL DEFAULT 'aktif';

-- Workers Logs 3 gün saklıyor; güvenlik kararları kalıcı olmalı. Belge içeriği YAZILMAZ (tehdit modeli T10).
CREATE TABLE IF NOT EXISTS guvenlik_kararlari (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id       TEXT NOT NULL,
  desenler     TEXT NOT NULL,                       -- JSON dizi: eşleşen desenler
  desen_surumu TEXT NOT NULL,                       -- src/guvenlik.ts → DESEN_SURUMU
  karar        TEXT NOT NULL,                       -- karantina | serbest
  karar_veren  TEXT NOT NULL,
  gerekce      TEXT,
  zaman        TEXT NOT NULL DEFAULT (datetime('now'))
);
