CREATE TABLE IF NOT EXISTS documents (
  id   INTEGER PRIMARY KEY,
  name TEXT
);

CREATE TABLE IF NOT EXISTS chunks (
  id      TEXT PRIMARY KEY,   -- "<docId>-<parçaNo>", Vectorize'daki vektör kimliğiyle aynı
  doc_id  INTEGER,
  content TEXT
);
