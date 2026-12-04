import "server-only";
import { Redis } from "@upstash/redis";
import { getConfig } from "./config.js";

const globalState =
  globalThis.__healthosRedis || (globalThis.__healthosRedis = { client: null, key: "" });

/** Returns a cached Upstash Redis REST client, or null when unconfigured. */
export function getRedis() {
  const { upstashRedis } = getConfig();
  if (!upstashRedis.enabled) return null;
  const key = `${upstashRedis.url}|${upstashRedis.token}`;
  if (!globalState.client || globalState.key !== key) {
    globalState.client = new Redis({
      url: upstashRedis.url,
      token: upstashRedis.token,
    });
    globalState.key = key;
  }
  return globalState.client;
}
