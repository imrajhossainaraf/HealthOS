# HealthOS — Community Health & Emergency Network

Unified full-stack **Next.js 16 (App Router, React 19, Tailwind v4)** + **MongoDB** serverless platform with real-time SOS & responder presence over **Pusher Channels** (or self-hosted Soketi) and durable staged escalation via **Upstash QStash**. Offline-first (works in `localStorage` when offline; syncs seamlessly to your account over same-origin `/api/*`).

## Architecture

```
client/   Unified Full-Stack Next.js 16 App (Vercel Serverless)
          ├── src/app/                  Pages, SSR Public Cards (/u, /summary, /blood, /invite, /p)
          ├── src/app/api/              56 App Router Route Handlers (same-origin /api/*)
          ├── src/proxy.js              Next.js 16 Proxy (global rate limit, Request ID, optional CORS)
          ├── src/instrumentation.js    Startup validation & server error hook
          ├── src/server/               Pooled MongoDB, JWT+HttpOnly auth, Zod v4, Pusher, QStash, Places, AI, Email, Web Push
          ├── scripts/ensure-indexes.mjs Idempotent MongoDB index & TTL migration script
          └── test/                     Unit + live Next.js API & SSR parity test suite
```

## Run locally

Requires MongoDB running locally (`mongodb://127.0.0.1:27017`) or MongoDB Atlas:

```bash
cd client
cp .env.example .env.local   # set MONGODB_URI, JWT_SECRET, etc.
npm install
npm run db:indexes           # create MongoDB & TTL indexes once per environment
npm run dev                  # http://localhost:3000 (frontend + /api/*)
```

Optional integrations (Pusher, Upstash Redis, Upstash QStash, Brevo/SMTP, Google OAuth, VAPID Web Push, Google Places, OpenRouter AI) all degrade gracefully when unset in local development.

## Testing

```bash
cd client
npm run lint
npm run build
npm run test:api             # runs unit + live Next.js 16 API & SSR integration suite
```

## Core API surface (`/api/*`)

| Area | Routes | Auth | Purpose |
|------|--------|------|---------|
| Health | `GET /api/health` (`?deep=1`) | – | Liveness & optional DB ping |
| Auth & OAuth | `/api/auth/{register,verify-otp,resend-otp,login,logout,forgot-password,reset-password,change-password,account,me}`, `/api/auth/google{,/status,/callback}`, `/api/auth/oauth/exchange` | Mixed | Email/OTP, JWT + `HttpOnly` cookie session, Google OAuth |
| Store | `GET /api/store`, `GET/PUT /api/store/:key` | ✓ | Per-user synced document vault |
| Users & QR ID | `/api/users/{location,me/card-meta,me/card-privacy,me/rotate-tokens,me/card-scans,me/entitlements}`, `GET /api/users/card/:token` | Mixed | Privacy-filtered QR card, scan audit, entitlements |
| SOS & Realtime | `GET /api/alerts`, `POST /api/alerts/sos`, `DELETE /api/alerts/sos/:id`, `POST /api/alerts/sos/:id/respond`, `POST /api/realtime/{auth,volunteer}`, `GET /api/realtime/volunteers`, `POST /api/internal/sos/escalate` | ✓ / QStash | Durable 3-stage SOS escalation & volunteer presence |
| Panic Link | `GET/POST /api/alert/p/:token` | – | Confirmation-gated panic trigger with 5-min cooldown |
| Donors & Blood | `/api/donors{,/:id,/:id/contact,/:id/log-donation}`, `/api/blood-requests{,/:id,/:id/pledge,/:id/status}` | Mixed | Masked blood donor network & urgent blood requests |
| Vitals & Care Circle | `/api/vitals{,/:id,/doses}`, `/api/care-circle{,/invite,/invite/:token,/invite/:token/accept,/checkin,/members/:id}`, `/api/summaries{,/:token}` | Mixed | Vitals risk alerts, adherence logs, Care Circle, 24h doctor summaries |
| Places, AI, Push | `/api/places/{status,nearby,geocode,photo}`, `/api/ai/{status,chat,check-safety,scan-prescription}`, `/api/prescriptions/email`, `/api/push/{key,subscribe,unsubscribe}`, `/api/waitlist` | Mixed | CDN-cached facilities, OpenRouter Copilot, Web Push, waitlist |

## Production deployment (Vercel)

1. Connect the repository in Vercel with **Root Directory** set to `client`.
2. Configure environment variables from `client/.env.example`:
   - **Required:** `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET` (32+ chars), `NEXT_PUBLIC_SITE_URL`.
   - **Recommended for scale:** Pusher Channels (`PUSHER_*` & `NEXT_PUBLIC_PUSHER_*`), Upstash Redis (`UPSTASH_REDIS_REST_*`), Upstash QStash (`QSTASH_*`), and Brevo (`BREVO_API_KEY`).
   - **Google OAuth:** Set Authorized Redirect URI to `https://<your-domain>/api/auth/google/callback`.
3. Run `MONGODB_URI=<prod-uri> npm run db:indexes` once against your production database.
