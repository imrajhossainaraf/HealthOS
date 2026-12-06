// Next.js 16 server instrumentation hook — validates production config once per
// server instance startup and captures unhandled server errors.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getConfig } = await import("./server/config.js");
  const cfg = getConfig();
  if (!cfg.isTest) {
    const flags = [
      cfg.pusher.enabled ? "pusher" : "pusher:off",
      cfg.upstashRedis.enabled ? "redis" : "redis:memory-fallback",
      cfg.qstash.enabled ? "qstash" : "qstash:local-fallback",
      cfg.googlePlaces.enabled ? "places:google" : "places:google-key-unset",
      cfg.ai.enabled ? "ai:openrouter" : "ai:offline",
      cfg.push.enabled ? "webpush:on" : "webpush:off",
    ];
    console.log(`[healthos] server ready (${cfg.dbName}) — ${flags.join(" · ")}`);
  }
}

export async function onRequestError(err, request, context) {
  console.error(
    `[healthos:error] ${request.method} ${request.path} (${context.routeType}:${context.routePath}):`,
    err?.message || err
  );
}
