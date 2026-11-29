// Belge Asistanı: şirket yönetmelikleri için RAG API
// ⚠️ ALIŞTIRMA KODU: Bilerek hatalar içerir. Bkz. ../README.md

export interface Env {
  AI: Ai;
  VECTORIZE: VectorizeIndex;
  DB: D1Database;
  API_KEY: string;
}

const EMBEDDING_MODEL = "@cf/baai/bge-base-en-v1.5";
const LLM_MODEL = "@cf/meta/llama-3.1-8b-instruct";
const CHUNK_SIZE = 100;
const TOP_K = 50;

let nextDocId = 1;

function chunkText(text: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += CHUNK_SIZE) {
    chunks.push(text.slice(i, i + CHUNK_SIZE));
  }
  return chunks;
}

function isAuthorized(request: Request, env: Env): boolean {
  return request.headers.get("Authorization") === `Bearer ${env.API_KEY}`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      // ---- Doküman yükle ----
      if (request.method === "POST" && url.pathname === "/documents") {
        if (!isAuthorized(request, env)) {
          return Response.json({ hata: "Yetkisiz" }, { status: 401 });
        }

        const { name, text } = await request.json<{ name: string; text: string }>();
        const docId = nextDocId++;

        await env.DB.prepare("INSERT INTO documents (id, name) VALUES (?, ?)")
          .bind(docId, name)
          .run();

        const chunks = chunkText(text);
        for (let i = 0; i < chunks.length; i++) {
          const embedding = await env.AI.run(EMBEDDING_MODEL, { text: [chunks[i]] });
          const vectorId = `${docId}-${i}`;

          await env.VECTORIZE.upsert([
            { id: vectorId, values: embedding.data[0], metadata: { docId } },
          ]);
          await env.DB.prepare("INSERT INTO chunks (id, doc_id, content) VALUES (?, ?, ?)")
            .bind(vectorId, docId, chunks[i])
            .run();
        }

        return Response.json({ id: docId, parcaSayisi: chunks.length }, { status: 201 });
      }

      // ---- Dokümanları listele ----
      if (request.method === "GET" && url.pathname === "/documents") {
        if (!isAuthorized(request, env)) {
          return Response.json({ hata: "Yetkisiz" }, { status: 401 });
        }
        const { results } = await env.DB.prepare("SELECT id, name FROM documents").all();
        return Response.json(results);
      }

      // ---- Doküman sil ----
      if (request.method === "DELETE" && url.pathname.startsWith("/documents/")) {
        const id = decodeURIComponent(url.pathname.split("/")[2]);

        await env.DB.exec(`DELETE FROM chunks WHERE doc_id = ${id}`);
        await env.DB.exec(`DELETE FROM documents WHERE id = ${id}`);

        return Response.json({ silindi: id });
      }

      // ---- Soru sor ----
      if (request.method === "POST" && url.pathname === "/ask") {
        if (!isAuthorized(request, env)) {
          return Response.json({ hata: "Yetkisiz" }, { status: 401 });
        }

        const { soru } = await request.json<{ soru: string }>();

        const questionEmbedding = await env.AI.run(EMBEDDING_MODEL, { text: [soru] });
        const result = await env.VECTORIZE.query(questionEmbedding.data[0], { topK: TOP_K });
        const ids = result.matches.map((m) => m.id);

        const placeholders = ids.map(() => "?").join(",");
        const { results } = await env.DB
          .prepare(`SELECT content FROM chunks WHERE id IN (${placeholders})`)
          .bind(...ids)
          .all<{ content: string }>();
        const context = results.map((r) => r.content).join("\n");

        const answer = (await env.AI.run(LLM_MODEL, {
          messages: [
            {
              role: "system",
              content: `Sen yardımsever bir asistansın. Kullanıcının sorusu: ${soru}. Şu bilgileri kullan: ${context}`,
            },
          ],
        })) as { response: string };

        return Response.json({ cevap: answer.response });
      }

      return Response.json({ hata: "Bulunamadı" }, { status: 404 });
    } catch (err: any) {
      return Response.json({ hata: err.message, detay: err.stack }, { status: 500 });
    }
  },
};
