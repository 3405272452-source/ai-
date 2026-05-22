-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Add embedding column to character_memories
ALTER TABLE "wanjiedaoyou_character_memories"
  ADD COLUMN "embedding" vector(1024);

-- Create HNSW index for cosine similarity search
CREATE INDEX "memories_embedding_cosine_idx"
  ON "wanjiedaoyou_character_memories"
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 200);
