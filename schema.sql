CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,                        -- A1: crypto.randomUUID(), global sayaç yok
  name        TEXT NOT NULL,                           -- A7: boş olamaz
  chunk_count INTEGER NOT NULL,                        -- A4: Silerken hangi vektörlerin silineceğini hesaplamak için
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chunks (
  id      TEXT PRIMARY KEY,                            -- "<docId>-<parçaNo>", Vectorize'daki vektör kimliğiyle aynı
  doc_id  TEXT NOT NULL REFERENCES documents(id),      -- Sahipsiz parça oluşamaz
  content TEXT NOT NULL
);

-- doc_id ile silme ve birleştirme tüm tabloyu taramasın
CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
