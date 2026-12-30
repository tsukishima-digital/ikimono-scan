import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { bindings } from "cf/config";
import inject from "light-my-request";
import { createServer } from "vite";

// cf r2 objects put has no create-only flag. Use the cf Vite plugin's R2
// binding to check If-None-Match atomically, without exposing a Vite port.
export async function upload(bucket, file, digest, { localState } = {}) {
  const bytes = await readFile(file);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new Error("Model changed after verification");
  }

  const remote = localState === undefined;
  const server = await createServer({
    root: resolve(import.meta.dirname, ".."),
    configFile: false,
    envDir: false,
    publicDir: false,
    appType: "custom",
    server: { middlewareMode: true, watch: null, ws: false, hmr: false },
    plugins: [
      cloudflare({
        config: () => ({
          worker: {
            name: "ikimono-model-upload",
            compatibilityDate: "2026-08-10",
            entrypoint: "./scripts/model-upload-worker.mjs",
            env: {
              MODELS: bindings.r2({ name: bucket, dev: { remote } }),
              MODEL_KEY: bindings.text(basename(file)),
              MODEL_SHA256: bindings.text(digest),
            },
          },
        }),
        types: { generate: false },
        remoteBindings: remote,
        persistState: remote ? false : { path: localState },
        inspectorPort: false,
      }),
    ],
  });

  try {
    const result = await inject(server.middlewares, { method: "PUT", url: "/upload", payload: bytes });
    if (result.statusCode === 201) return true;
    if (result.statusCode === 412) return false;
    throw new Error(`Conditional R2 upload failed (HTTP ${result.statusCode})`);
  } finally {
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , bucket, file, digest] = process.argv;
  const created = await upload(bucket, file, digest);
  // publish_model.py checks the stored bytes independently in both cases.
  console.log(created ? "Created new object" : "Kept existing object");
}
