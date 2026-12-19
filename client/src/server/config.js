// Runtime server configuration (lazy getters so `next build` never fails
// when production-only secrets are absent at build time).

export function getConfig() {
  const isProd = process.env.NODE_ENV === "production";
  const isTest =
    process.env.NODE_ENV === "test" || process.env.APP_ENV === "test";
  const jwtSecret = process.env.JWT_SECRET || "";

  if (isProd && jwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET must be set to a strong (32+ char) value in production."
    );
  }

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    isProd,
    isTest,
    siteUrl,
    allowedOrigins,
    jwtSecret: jwtSecret || "dev-insecure-secret-do-not-use-in-prod",
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
    mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
    dbName: process.env.MONGODB_DB || "healthos",

    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirectUri: process.env.GOOGLE_REDIRECT_URI || `${siteUrl}/api/auth/google/callback`,
      get enabled() {
        return Boolean(this.clientId && this.clientSecret);
      },
    },

    push: {
      publicKey: process.env.VAPID_PUBLIC_KEY || "",
      privateKey: process.env.VAPID_PRIVATE_KEY || "",
      subject: process.env.VAPID_SUBJECT || "mailto:alerts@healthos.local",
      get enabled() {
        return Boolean(this.publicKey && this.privateKey);
      },
    },

    sosStage2Ms: Number(process.env.SOS_STAGE2_MS) || 15_000,
    sosStage3Ms: Number(process.env.SOS_STAGE3_MS) || 35_000,

    googlePlaces: {
      apiKey: process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "",
      get enabled() {
        return Boolean(this.apiKey);
      },
    },

    geoapify: {
      apiKey: process.env.GEOAPIFY_API_KEY || "",
      get enabled() {
        return Boolean(this.apiKey);
      },
    },

    placesProvider: (process.env.PLACES_PROVIDER || "auto").trim().toLowerCase(),

    ai: {
      apiKey: process.env.OPENROUTER_API_KEY || "",
      model: process.env.OPENROUTER_MODEL || "openrouter/free",
      textFallbackModels: (() => {
        const rawPrimary = (process.env.OPENROUTER_MODEL || "").trim();
        const isDeadFreeSlug = rawPrimary === "openai/gpt-oss-120b:free";
        const configured = (process.env.OPENROUTER_TEXT_FALLBACKS || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const defaults = [
          "openrouter/free",
          "google/gemma-4-31b-it:free",
          "google/gemma-4-26b-a4b-it:free",
          "meta-llama/llama-3.3-70b-instruct:free",
          "mistralai/mistral-small-3.1-24b-instruct:free",
          "nvidia/nemotron-3-nano-30b-a3b:free",
        ];
        const primaryList =
          !rawPrimary || isDeadFreeSlug ? ["openrouter/free"] : [rawPrimary, "openrouter/free"];
        return [...new Set([...primaryList, ...(configured.length ? configured : defaults)])];
      })(),
      visionModel: process.env.OPENROUTER_VISION_MODEL || "openrouter/free",
      visionFallbackModels: (() => {
        const primary = process.env.OPENROUTER_VISION_MODEL || "openrouter/free";
        const configured = (process.env.OPENROUTER_VISION_FALLBACKS || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const defaults = [
          "openrouter/free",
          "nvidia/nemotron-3.5-super-vl:free",
          "google/gemma-4-31b-it:free",
          "google/gemma-4-26b-a4b-it:free",
          "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        ];
        return [...new Set([primary, ...(configured.length ? configured : defaults)])];
      })(),
      baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
      appUrl: process.env.OPENROUTER_APP_URL || siteUrl,
      appTitle: process.env.OPENROUTER_APP_TITLE || "HealthOS",
      get enabled() {
        return Boolean(this.apiKey);
      },
    },

    pusher: {
      appId: process.env.PUSHER_APP_ID || "",
      key: process.env.PUSHER_KEY || process.env.NEXT_PUBLIC_PUSHER_KEY || "",
      secret: process.env.PUSHER_SECRET || "",
      cluster: process.env.PUSHER_CLUSTER || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2",
      host: process.env.PUSHER_HOST || "",
      port: process.env.PUSHER_PORT ? Number(process.env.PUSHER_PORT) : undefined,
      useTLS: process.env.PUSHER_USE_TLS !== "false",
      get enabled() {
        return Boolean(this.appId && this.key && this.secret);
      },
    },

    upstashRedis: {
      url: process.env.UPSTASH_REDIS_REST_URL || "",
      token: process.env.UPSTASH_REDIS_REST_TOKEN || "",
      get enabled() {
        return Boolean(this.url && this.token);
      },
    },

    qstash: {
      url: process.env.QSTASH_URL || "",
      token: process.env.QSTASH_TOKEN || "",
      currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY || "",
      nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || "",
      get enabled() {
        return Boolean(this.token);
      },
    },

    internalSecret: process.env.INTERNAL_CRON_SECRET || "",
  };
}
