import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { getConfig } from "./config.js";
import { getRedis } from "./redis.js";
import { getClientIp, json } from "./http.js";

const TIERS = {
  general: { max: 120, testMax: 2000, windowSec: 60, windowStr: "60 s" },
  auth: { max: 40, testMax: 1000, windowSec: 15 * 60, windowStr: "15 m" },
  ai: { max: 20, testMax: 500, windowSec: 60, windowStr: "60 s" },
  places: { max: 60, testMax: 500, windowSec: 60, windowStr: "60 s" },
  donorContact: {
    max: 15,
    testMax: 500,
    windowSec: 60 * 60,
    windowStr: "1 h",
    message: "Too many contact reveals — please wait before requesting more.",
  },
  prescriptionEmail: {
    max: 15,
    testMax: 500,
    windowSec: 60 * 60,
    windowStr: "1 h",
    message: "Too many prescription emails sent — please try again later.",
  },
  waitlist: {
    max: 15,
    testMax: 500,
    windowSec: 60 * 60,
    windowStr: "1 h",
    message: "Too many submissions — please try again later.",
  },
};

const globalStore =
  globalThis.__healthosRateLimits ||
  (globalThis.__healthosRateLimits = {
    upstashLimiters: new Map(),
    memoryBuckets: new Map(),
  });

function getUpstashLimiter(tierName, tier, max) {
  const redis = getRedis();
  if (!redis) return null;
  const cacheKey = `${tierName}:${max}:${tier.windowStr}`;
  if (!globalStore.upstashLimiters.has(cacheKey)) {
    globalStore.upstashLimiters.set(
      cacheKey,
      new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(max, tier.windowStr),
        prefix: `healthos:rl:${tierName}`,
        analytics: false,
      })
    );
  }
  return globalStore.upstashLimiters.get(cacheKey);
}

function checkMemoryBucket(bucketKey, max, windowMs) {
  const now = Date.now();
  const buckets = globalStore.memoryBuckets;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }
  const existing = buckets.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(bucketKey, { count: 1, resetAt });
    return { success: true, limit: max, remaining: max - 1, reset: resetAt };
  }
  existing.count += 1;
  const remaining = Math.max(0, max - existing.count);
  return {
    success: existing.count <= max,
    limit: max,
    remaining,
    reset: existing.resetAt,
  };
}

/**
 * Enforce a named rate limit tier. Returns `{ ok: true, headers }` or
 * `{ ok: false, response }` (HTTP 429).
 */
export async function checkRateLimit(request, tierName = "general", identity = null) {
  const tier = TIERS[tierName] || TIERS.general;
  const { isTest } = getConfig();
  const max = isTest ? tier.testMax : tier.max;
  const id = identity || getClientIp(request);

  let result;
  const upstash = getUpstashLimiter(tierName, tier, max);
  if (upstash) {
    try {
      result = await upstash.limit(id);
    } catch (err) {
      console.error("[ratelimit] Upstash fallback to memory:", err?.message || err);
      result = checkMemoryBucket(`${tierName}:${id}`, max, tier.windowSec * 1000);
    }
  } else {
    result = checkMemoryBucket(`${tierName}:${id}`, max, tier.windowSec * 1000);
  }

  const retryAfterSec = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  const headers = {
    "RateLimit-Limit": String(result.limit),
    "RateLimit-Remaining": String(result.remaining),
    "RateLimit-Reset": String(retryAfterSec),
  };

  if (!result.success) {
    return {
      ok: false,
      response: json(
        { error: tier.message || "Too many requests — please slow down." },
        { status: 429, headers: { ...headers, "Retry-After": String(retryAfterSec) } }
      ),
    };
  }

  return { ok: true, headers };
}
