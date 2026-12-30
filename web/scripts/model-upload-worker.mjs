// Only the in-process publisher runs this Worker. The key and checksum are
// fixed by the verified bundle, never chosen by the incoming request.
export default {
  async fetch(request, env) {
    if (request.method !== "PUT") return new Response(null, { status: 405 });

    const created = await env.MODELS.put(env.MODEL_KEY, await request.arrayBuffer(), {
      onlyIf: new Headers({ "If-None-Match": "*" }),
      sha256: env.MODEL_SHA256,
      httpMetadata: {
        contentType: "application/octet-stream",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    return new Response(null, { status: created ? 201 : 412 });
  },
};
