CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,                        -- A1: crypto.randomUUID(), global sayaç yok
  name        TEXT NOT NULL,                           -- A7: boş olamaz
  chunk_count INTEGER NOT NULL,                        -- A4: Silerken hangi vektörlerin silineceğini hesaplamak için
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  durum       TEXT NOT NULL DEFAULT 'aktif'            -- ADR-007: aktif | karantina
);

-- Yol haritası 9: Günlük kota kullanım sayacı (tahmini)
CREATE TABLE IF NOT EXISTS kullanim (
  gun          TEXT PRIMARY KEY,
  soru         INTEGER NOT NULL DEFAULT 0,
  noron        REAL NOT NULL DEFAULT 0,
  esik_uyarisi INTEGER NOT NULL DEFAULT 0
);

-- ADR-007: Kalıcı güvenlik karar kaydı (belge içeriği yazılmaz)
CREATE TABLE IF NOT EXISTS guvenlik_kararlari (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id       TEXT NOT NULL,
  desenler     TEXT NOT NULL,
  desen_surumu TEXT NOT NULL,
  karar        TEXT NOT NULL,
  karar_veren  TEXT NOT NULL,
  gerekce      TEXT,
  zaman        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chunks (
  id      TEXT PRIMARY KEY,                            -- "<docId>-<parçaNo>", Vectorize'daki vektör kimliğiyle aynı
  doc_id  TEXT NOT NULL REFERENCES documents(id),      -- Sahipsiz parça oluşamaz
  content TEXT NOT NULL
);

-- doc_id ile silme ve birleştirme tüm tabloyu taramasın
CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
