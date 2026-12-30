// @vitest-environment node
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { expect, it, vi } from "vitest";
import worker from "../../infra/production/worker/index.js";
import uploader from "./model-upload-worker.mjs";
import { upload } from "./put-model.mjs";

const key = "species-v0.2.0.onnx";
const request = (name) => new Request("https://example.test/models/" + name);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

it("allows one concurrent writer and serves only that immutable model", async () => {
  const runtime = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: await readFile("../infra/production/worker/index.js", "utf8"),
    compatibilityDate: "2026-08-10",
    r2Buckets: ["MODELS"],
    cf: false,
  }));
  try {
    const MODELS = await runtime.getR2Bucket("MODELS");
    const files = [Buffer.from("first"), Buffer.from("second")];
    const put = (file) => uploader.fetch(
      new Request("http://localhost/upload", { method: "PUT", body: file }),
      { MODELS, MODEL_KEY: key, MODEL_SHA256: digest(file) },
    );
    const results = await Promise.all(files.map(put));
    expect(results.map((result) => result.status).sort()).toEqual([201, 412]);
    const winner = files[results.findIndex((result) => result.status === 201)];
    expect((await put(winner)).status).toBe(412);
    const response = await runtime.dispatchFetch(request(key).url);
    expect(await response.text()).toBe(winner.toString());
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect((await runtime.dispatchFetch(request("absent.onnx").url)).status).toBe(404);
  } finally {
    await runtime.dispose();
  }
}, 30000);

it("writes once via the cf binding and reads the original raw bytes via cf", async () => {
  const localState = await mkdtemp(join(tmpdir(), "model-test-"));
  const path = join(localState, key);
  const bucket = "local-model-test";
  const bytes = Buffer.from([0, 255, 1, 13, 10, 128]);
  try {
    await writeFile(path, bytes);
    await expect(upload(bucket, path, digest("wrong"), { localState })).rejects.toThrow("changed");
    expect(await upload(bucket, path, digest(bytes), { localState })).toBe(true);
    await writeFile(path, "replacement");
    expect(await upload(bucket, path, digest("replacement"), { localState })).toBe(false);

    const { stdout } = await promisify(execFile)(
      "node_modules/.bin/cf",
      ["r2", "objects", "get", key, "--bucket-name", bucket, "--local", "--persist-to", localState],
      { encoding: "buffer", env: { ...process.env, CF_SEND_TELEMETRY: "false", CI: "1" } },
    );
    expect(stdout).toEqual(bytes);
  } finally {
    await rm(localState, { recursive: true, force: true });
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
