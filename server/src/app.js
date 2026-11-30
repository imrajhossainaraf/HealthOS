import http from "node:http";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";

import { config } from "./config.js";
import { authRouter } from "./routes/auth.routes.js";
import { oauthRouter } from "./routes/oauth.routes.js";
import { usersRouter } from "./routes/users.routes.js";
import { storeRouter } from "./routes/store.routes.js";
import { donorsRouter } from "./routes/donors.routes.js";
import { alertsRouter } from "./routes/alerts.routes.js";
import { alertTriggerRouter } from "./routes/alertTrigger.routes.js";
import { aiRouter } from "./routes/ai.routes.js";
import { prescriptionsRouter } from "./routes/prescriptions.routes.js";
import { pushRouter } from "./routes/push.routes.js";
import { placesRouter } from "./routes/places.routes.js";
import { waitlistRouter } from "./routes/waitlist.routes.js";
import { vitalsRouter } from "./routes/vitals.routes.js";
import { summaryRouter } from "./routes/summary.routes.js";
import { careCircleRouter } from "./routes/careCircle.routes.js";
import { bloodRequestsRouter } from "./routes/bloodRequests.routes.js";
import { initRealtime } from "./realtime.js";

/** Build the Express app + HTTP server + Socket.IO instance (does not listen). */
export function createServer() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
        cb(new Error("Not allowed by CORS"));
      },
      credentials: true,
    })
  );
  const json512 = express.json({ limit: "512kb" });
  const json6mb = express.json({ limit: "6mb" });
  app.use((req, res, next) =>
    req.path === "/api/ai/scan-prescription" ? json6mb(req, res, next) : json512(req, res, next)
  );

  const isTestEnv = process.env.NODE_ENV === "test";
  const generalLimiter = rateLimit({
    windowMs: 60_000,
    max: isTestEnv ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60_000,
    max: isTestEnv ? 500 : 40,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api", generalLimiter);

  app.get("/", (req, res) =>
    res.json({
      status: "ok",
      service: "HealthOS API",
      message: "Server is up and running",
      time: new Date().toISOString(),
    })
  );

  app.get("/api/health", (req, res) =>
    res.json({ status: "ok", time: new Date().toISOString() })
  );

  app.use("/api/auth", authLimiter, authRouter);
  app.use("/api/auth", oauthRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/store", storeRouter);
  app.use("/api/donors", donorsRouter);
  app.use("/api/alerts", alertsRouter);
  app.use("/api/alert", alertTriggerRouter);
  app.use("/api/ai", aiRouter);
  app.use("/api/prescriptions", prescriptionsRouter);
  app.use("/api/push", pushRouter);
  app.use("/api/places", placesRouter);
  app.use("/api/waitlist", waitlistRouter);
  app.use("/api/vitals", vitalsRouter);
  app.use("/api/summaries", summaryRouter);
  app.use("/api/care-circle", careCircleRouter);
  app.use("/api/blood-requests", bloodRequestsRouter);

  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.message === "Not allowed by CORS") {
      return res.status(403).json({ error: "Origin not allowed" });
    }
    console.error("[error]", err);
    res
      .status(err.status || 500)
      .json({ error: config.isProd ? "Internal server error" : String(err?.message || err) });
  });

  const server = http.createServer(app);
  const io = initRealtime(server);
  return { app, server, io };
}
