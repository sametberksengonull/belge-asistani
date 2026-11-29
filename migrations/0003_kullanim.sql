-- Yol haritası 9: Günlük kota kullanım sayacı (cf-infra-architect önerisi). Yeni token izni gerektirmez.
-- Uygulama: npx wrangler d1 execute belge-db --remote --file=migrations/0003_kullanim.sql
CREATE TABLE IF NOT EXISTS kullanim (
  gun          TEXT PRIMARY KEY,            -- UTC tarih (YYYY-MM-DD); Workers AI kotası 00:00 UTC'de sıfırlanır
  soru         INTEGER NOT NULL DEFAULT 0,  -- LLM'e giden soru sayısı
  noron        REAL NOT NULL DEFAULT 0,     -- usage.neurons toplamı (tahmini, sadece bu uygulamanın LLM çağrıları)
  esik_uyarisi INTEGER NOT NULL DEFAULT 0   -- %80 eşiği uyarısı bugün loglandı mı
);
