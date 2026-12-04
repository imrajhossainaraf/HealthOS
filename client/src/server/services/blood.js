import "server-only";

export const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

export const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

export function bloodRequestToClient(row, viewerId) {
  const pledges = Array.isArray(row.pledges) ? row.pledges : [];
  return {
    id: row._id?.toString(),
    patientName: row.patientName,
    bloodGroup: row.bloodGroup,
    compatibleGroups:
      row.compatibleGroups || COMPATIBLE_DONORS[row.bloodGroup] || [row.bloodGroup],
    unitsNeeded: row.unitsNeeded || 1,
    hospitalName: row.hospitalName,
    area: row.area,
    contactPhone: row.contactPhone,
    urgency: row.urgency || "urgent",
    notes: row.notes || "",
    status: row.status || "open",
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    pledgesCount: pledges.length,
    pledges: viewerId && row.userId === viewerId ? pledges : [],
    userPledged: Boolean(viewerId && pledges.some((p) => p.userId === viewerId)),
    isOwner: Boolean(viewerId && row.userId === viewerId),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}
