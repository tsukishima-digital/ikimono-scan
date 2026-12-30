// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import worker from "../../infra/production/worker/index.js";
import { putIfMissing } from "./put-model.mjs";

const key = "species-v0.2.0.onnx";
const request = (name) => new Request("https://example.test/models/" + name);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

it("allows one concurrent writer and serves only that immutable model", async () => {
  const dir = await mkdtemp(join(tmpdir(), "model-test-"));
  const configPath = join(dir, "wrangler.json");
  let proxy;
  try {
    await writeFile(configPath, JSON.stringify({
      name: "model-test",
      compatibility_date: "2026-08-10",
      r2_buckets: [{ binding: "MODELS", bucket_name: "local-model-test" }],
    }));
    proxy = await getPlatformProxy({ configPath, persist: false, remoteBindings: false, envFiles: [] });
    const bucket = proxy.env.MODELS;
    const files = [Buffer.from("first"), Buffer.from("second")];
    await expect(putIfMissing(bucket, key, files[0], digest(files[1]))).rejects.toThrow("changed");
    expect(await bucket.head(key)).toBeNull();
    const results = await Promise.all(files.map((file) => putIfMissing(bucket, key, file, digest(file))));
    expect(results.filter(Boolean)).toHaveLength(1);
    const winner = files[results.findIndex(Boolean)];
    expect(await putIfMissing(bucket, key, winner, digest(winner))).toBeNull();
    const response = await worker.fetch(request(key), proxy.env);
    expect(await response.text()).toBe(winner.toString());
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect((await worker.fetch(request("absent.onnx"), proxy.env)).status).toBe(404);
  } finally {
    await proxy?.dispose();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

it.each(["manifest.json", "v0.1.0.md", "v0.2.0.md"])("serves %s from tracked assets", async (file) => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response("release"));
  const env = { ASSETS: { fetch }, MODELS: { get: vi.fn() } };
  const response = await worker.fetch(request(file), env);
  expect(response.headers.get("cache-control")).toBe("no-cache");
  expect(await response.text()).toBe("release");
  fetch.mockResolvedValueOnce(new Response("SPA", { headers: { "content-type": "text/html" } }));
  expect((await worker.fetch(request(file), env)).status).toBe(404);
  expect(env.MODELS.get).not.toHaveBeenCalled();
});
