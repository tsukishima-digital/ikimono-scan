// Terraform uploads this directory as static assets alongside its own Worker.
import { strict as assert } from "node:assert";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const assets = ".cloudflare/output/v1/workers/default/assets";
assert((await readFile(join(assets, "index.html"))).length > 0, "Missing app entrypoint");
for (const file of ["_headers", "models/manifest.json"]) {
  assert.deepEqual(await readFile(join(assets, file)), await readFile(join("public", file)), file);
}
const files = await readdir(assets, { recursive: true });
assert(!files.some((file) => file.endsWith(".onnx")), "Model weights must be served from R2");
