import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: {
    cacheDir: "",
    allowLocalModels: true,
    allowRemoteModels: true,
  },
  pipeline: vi.fn(),
}));

vi.mock("@huggingface/transformers", () => mocks);

import { embedTexts } from "@/lib/semantic/model";

describe("semantic embedding model cache", () => {
  let cacheDir: string;
  const previousCacheDir = process.env.EMBEDDING_CACHE_DIR;

  beforeEach(async () => {
    vi.resetAllMocks();
    cacheDir = await mkdtemp(path.join(tmpdir(), "scholarbase-model-test-"));
    process.env.EMBEDDING_CACHE_DIR = cacheDir;
  });

  afterEach(async () => {
    await rm(cacheDir, { recursive: true, force: true });
    if (previousCacheDir === undefined) {
      delete process.env.EMBEDDING_CACHE_DIR;
    } else {
      process.env.EMBEDDING_CACHE_DIR = previousCacheDir;
    }
  });

  it("clears a corrupt cache and retries model initialization once", async () => {
    const corruptAsset = path.join(cacheDir, "corrupt-model-asset");
    await mkdir(cacheDir, { recursive: true });
    await writeFile(corruptAsset, "invalid cached data");

    const vector = Array.from({ length: 384 }, () => 1);
    const extractor = vi.fn().mockResolvedValue({ tolist: () => [vector] });
    mocks.pipeline
      .mockRejectedValueOnce(new SyntaxError("Invalid cached config"))
      .mockResolvedValueOnce(extractor);

    await expect(embedTexts(["abstract"])).resolves.toEqual([vector]);

    expect(mocks.pipeline).toHaveBeenCalledTimes(2);
    await expect(readFile(corruptAsset)).rejects.toMatchObject({
      code: "ENOENT",
    });
  });
});
