// Shared client & server helpers for per-member clinical isolation ("self" vs family member IDs).

/**
 * Normalize any memberId input into a canonical non-empty string ("self" by default).
 */
export function normalizeMemberId(raw) {
  if (raw === null || raw === undefined) return "self";
  const clean = String(raw).trim().slice(0, 64);
  return clean || "self";
}

/**
 * True when an item stored in localStorage (prescription, medical history, etc.)
 * belongs to `memberId`. Legacy items without `memberId` resolve to `"self"`.
 */
export function matchesMember(item, memberId) {
  return normalizeMemberId(item?.memberId) === normalizeMemberId(memberId);
}

/**
 * MongoDB filter matching records for `memberId`.
 * For `"self"`, matches explicit `"self"` AND legacy documents missing `memberId`.
 */
export function mongoMemberFilter(memberId) {
  const id = normalizeMemberId(memberId);
  if (id === "self") {
    return {
      $or: [
        { memberId: "self" },
        { memberId: { $exists: false } },
        { memberId: null },
        { memberId: "" },
      ],
    };
  }
  return { memberId: id };
}
