import { Router } from "express";
import { collections } from "../db.js";
import { requireAuth } from "../auth.js";

export const alertsRouter = Router();

export function alertToClient(row) {
  const created =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt;
  return {
    id: row._id?.toString(),
    victim: row.victim || "Someone",
    reason: row.reason || "Emergency",
    area: row.area || "",
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    stage: row.stage || 1,
    status: row.status || "active",
    createdAt: created,
    // Expose only userId, display name, and timestamp — never leak responder emails.
    responders: Array.isArray(row.responders)
      ? row.responders.map((r) => ({
          userId: r.userId || null,
          name: r.name || "Responder",
          at: r.at,
        }))
      : [],
  };
}

// Authenticated: active network alerts (Stage 3 escalated, plus the caller's own alerts).
alertsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 6 * 3600_000);
    const rows = await collections
      .alerts()
      .find({
        createdAt: { $gte: since },
        status: { $ne: "cancelled" },
        $or: [{ stage: { $gte: 3 } }, { userId: req.user.id }],
      })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    res.json({ alerts: rows.map(alertToClient) });
  } catch (err) {
    next(err);
  }
});
