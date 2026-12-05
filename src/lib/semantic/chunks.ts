const DEFAULT_CHUNK_CHARACTERS = 900;

export function splitTextIntoChunks(
  text: string,
  maxCharacters = DEFAULT_CHUNK_CHARACTERS,
): string[] {
  const sentences = text
    .trim()
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  const addPiece = (piece: string) => {
    const next = current ? `${current} ${piece}` : piece;
    if (next.length <= maxCharacters) {
      current = next;
      return;
    }

    if (current) chunks.push(current);
    current = piece;
  };

  for (const sentence of sentences) {
    if (sentence.length <= maxCharacters) {
      addPiece(sentence);
      continue;
    }

    for (const word of sentence.split(/\s+/u)) {
      if (word.length <= maxCharacters) {
        addPiece(word);
        continue;
      }

      for (let offset = 0; offset < word.length; offset += maxCharacters) {
        addPiece(word.slice(offset, offset + maxCharacters));
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function splitJournalTextIntoChunks(
  text: string,
  maxCharacters = DEFAULT_CHUNK_CHARACTERS,
): string[] {
  const [title = "", ...bodyLines] = text.split("\n");
  const body = bodyLines.join("\n").trim();
  const titlePrefix = title.slice(0, Math.min(title.length, maxCharacters - 1));
  if (!body) return titlePrefix ? [titlePrefix] : [];

  const bodyLimit = Math.max(1, maxCharacters - titlePrefix.length - 1);
  return splitTextIntoChunks(body, bodyLimit).map((chunk) =>
    titlePrefix ? `${titlePrefix}\n${chunk}` : chunk,
  );
}

export function averageEmbeddingVectors(vectors: number[][]): number[] {
  if (vectors.length === 0) {
    throw new Error("Cannot average an empty set of embeddings.");
  }

  const dimensions = vectors[0]?.length ?? 0;
  if (dimensions === 0) {
    throw new Error("Embedding vectors must not be empty.");
  }

  const average = Array.from({ length: dimensions }, () => 0);
  for (const vector of vectors) {
    if (
      vector.length !== dimensions ||
      vector.some((value) => !Number.isFinite(value))
    ) {
      throw new Error("Embedding vectors have inconsistent dimensions or values.");
    }
    for (let index = 0; index < dimensions; index += 1) {
      average[index] += vector[index] / vectors.length;
    }
  }

  const norm = Math.sqrt(average.reduce((sum, value) => sum + value * value, 0));
  if (!Number.isFinite(norm) || norm === 0) {
    throw new Error("Embedding vectors could not be normalized.");
  }

  return average.map((value) => value / norm);
}
