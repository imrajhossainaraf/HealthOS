import "server-only";

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

export function maskPhone(phone) {
  const s = String(phone || "").trim();
  if (!s) return "";
  if (s.length <= 4) return "••••";
  const prefix = s.startsWith("+") ? s.slice(0, 4) : s.slice(0, 2);
  const suffix = s.slice(-2);
  return `${prefix}••••••${suffix}`;
}

export function coarseCoord(v) {
  return typeof v === "number" ? Math.round(v * 200) / 200 : null;
}

export function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function donorToClient(row, viewerId) {
  const lastDonatedAt = row.lastDonatedAt || null;
  const nextEligibleMs = lastDonatedAt
    ? new Date(lastDonatedAt).getTime() + NINETY_DAYS_MS
    : 0;
  const eligible =
    !lastDonatedAt || Number.isNaN(nextEligibleMs) || Date.now() >= nextEligibleMs;
  const nextEligibleDate = !eligible
    ? new Date(nextEligibleMs).toISOString().slice(0, 10)
    : null;

  return {
    id: row._id?.toString(),
    name: row.name,
    group: row.blood_group,
    area: row.area,
    phone: maskPhone(row.phone),
    hasPhone: Boolean(row.phone),
    available: row.available !== false,
    lastDonatedAt,
    eligible,
    nextEligibleDate,
    isOwner: Boolean(viewerId && row.userId === viewerId),
    lat: coarseCoord(row.lat),
    lng: coarseCoord(row.lng),
  };
}
