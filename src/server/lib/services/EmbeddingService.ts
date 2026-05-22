import * as memoryRepo from '@server/lib/repositories/memoryRepository';

const EMBEDDING_API_URL =
  process.env.EMBEDDING_API_URL || 'https://api.openai.com/v1/embeddings';
const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1024;

interface EmbeddingResponse {
  data: { embedding: number[]; index: number }[];
  usage: { prompt_tokens: number; total_tokens: number };
}

export class EmbeddingService {
  async generateEmbedding(text: string): Promise<number[]> {
    const input = text.slice(0, 8000);
    const res = await fetch(EMBEDDING_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${EMBEDDING_API_KEY}`,
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input,
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Embedding API error ${res.status}: ${err}`);
    }

    const json = (await res.json()) as EmbeddingResponse;
    return json.data[0].embedding;
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    const inputs = texts.map((t) => t.slice(0, 8000));
    const res = await fetch(EMBEDDING_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${EMBEDDING_API_KEY}`,
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: inputs,
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Embedding API error ${res.status}: ${err}`);
    }

    const json = (await res.json()) as EmbeddingResponse;
    return json.data
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
  }

  async embedAndStore(memoryId: string, content: string): Promise<void> {
    const embedding = await this.generateEmbedding(content);
    await memoryRepo.updateEmbedding(memoryId, embedding);
  }

  async embedAndStoreBatch(
    items: { id: string; content: string }[],
  ): Promise<void> {
    if (items.length === 0) return;

    const texts = items.map((i) => i.content);
    const embeddings = await this.generateEmbeddings(texts);

    for (let i = 0; i < items.length; i++) {
      await memoryRepo.updateEmbedding(items[i].id, embeddings[i]);
    }
  }

  async embedQuery(query: string): Promise<number[]> {
    return this.generateEmbedding(query);
  }
}

export const embeddingService = new EmbeddingService();
