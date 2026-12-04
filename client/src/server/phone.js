// Normalize phone numbers to E.164 international format while preserving
// Bangladesh local defaults (e.g. "01730-324865" -> "+8801730324865") and
// keeping foreign numbers intact (e.g. "+1 (415) 555-0199" -> "+14155550199").
export function normalizePhone(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";

  if (raw.startsWith("+")) {
    const digits = raw.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : "";
  }

  if (raw.startsWith("00")) {
    const digits = raw.slice(2).replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : "";
  }

  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";

  if (/^8801[3-9]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^01[3-9]\d{8}$/.test(digits)) return `+880${digits.slice(1)}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `+880${digits}`;

  return digits.length >= 7 && digits.length <= 15 ? `+${digits}` : "";
}
