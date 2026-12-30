// Wrangler's R2 CLI doesn't expose conditional writes. Use a temporary remote
// binding so R2 checks for an existing object atomically, even across machines.
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { getPlatformProxy } from "wrangler";

export async function putIfMissing(bucket, key, bytes, expectedSha256) {
  if (createHash("sha256").update(bytes).digest("hex") !== expectedSha256) {
    throw new Error("Model changed after verification");
  }
  return bucket.put(key, bytes, {
    onlyIf: new Headers({ "If-None-Match": "*" }),
    sha256: expectedSha256,
    httpMetadata: {
      contentType: "application/octet-stream",
      cacheControl: "public, max-age=31536000, immutable",
    },
  });
}

async function upload(bucketName, file, digest) {
  const directory = await mkdtemp(join(tmpdir(), "ikimono-model-"));
  const configPath = join(directory, "wrangler.json");
  let proxy;
  try {
    await writeFile(configPath, JSON.stringify({
      name: "ikimono-scan-model-upload",
      compatibility_date: "2026-08-10",
      r2_buckets: [{ binding: "MODELS", bucket_name: bucketName, remote: true }],
    }));
    proxy = await getPlatformProxy({
      configPath,
      remoteBindings: true,
      persist: false,
      envFiles: [],
    });
    const result = await putIfMissing(proxy.env.MODELS, basename(file), await readFile(file), digest);
    // publish_model.py verifies the remote bytes independently in both cases.
    console.log(result ? "Created new object" : "Kept existing object");
  } finally {
    await proxy?.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await upload(...process.argv.slice(2));
}
