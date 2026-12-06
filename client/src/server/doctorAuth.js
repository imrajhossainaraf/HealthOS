import "server-only";
// Scoped, short-lived, HttpOnly cookie sessions for the accountless QR-based Doctor Portal.
// Doctors NEVER need a HealthOS account; they authenticate with the patient's exact
// Doctor Access Password tied to the patient's QR card token.
import jwt from "jsonwebtoken";
import { getConfig } from "./config.js";
import { getCollections, toObjectId } from "./db.js";

export const DOCTOR_COOKIE_NAME = "healthos_doctor_session";
export const DOCTOR_SESSION_TTL_SEC = 2 * 3600; // 2 hours

export function signDoctorToken({
  patientUserId,
  cardToken,
  doctorTokenVersion = 0,
  doctorName,
  doctorRegNo = "",
  doctorClinic = "",
  doctorSpecialty = "",
}) {
  const { jwtSecret } = getConfig();
  return jwt.sign(
    {
      scope: "doctor_portal",
      patientUserId: String(patientUserId),
      cardToken: String(cardToken),
      dtv: Number(doctorTokenVersion) || 0,
      doctorName: String(doctorName || "Doctor").slice(0, 100),
      doctorRegNo: String(doctorRegNo || "").slice(0, 60),
      doctorClinic: String(doctorClinic || "").slice(0, 120),
      doctorSpecialty: String(doctorSpecialty || "").slice(0, 80),
    },
    jwtSecret,
    { expiresIn: DOCTOR_SESSION_TTL_SEC }
  );
}

export function buildDoctorCookieHeader(token) {
  const { isProd } = getConfig();
  const parts = [
    `${DOCTOR_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${DOCTOR_SESSION_TTL_SEC}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearDoctorCookieHeader() {
  const { isProd } = getConfig();
  const parts = [
    `${DOCTOR_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function readDoctorCookieFromRequest(request) {
  const cookieHeader = request?.headers?.get?.("cookie") || "";
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === DOCTOR_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

/**
 * Verify a doctor portal session cookie against the requested QR `cardToken`.
 * Automatically rejects if the patient rotated their QR token, changed/revoked their
 * doctor password (bumping doctorTokenVersion), or disabled the Doctor Portal.
 */
export async function verifyDoctorTokenForCard(rawJwt, expectedCardToken) {
  if (!rawJwt || !expectedCardToken) return { ok: false, error: "Doctor authorization required" };
  let payload;
  try {
    const { jwtSecret } = getConfig();
    payload = jwt.verify(rawJwt, jwtSecret);
  } catch {
    return { ok: false, error: "Doctor session expired. Please re-enter the password." };
  }

  if (
    !payload ||
    payload.scope !== "doctor_portal" ||
    payload.cardToken !== expectedCardToken ||
    !payload.patientUserId
  ) {
    return { ok: false, error: "Invalid doctor session for this patient." };
  }

  const oid = toObjectId(payload.patientUserId);
  if (!oid) return { ok: false, error: "Patient account not found." };

  const { users } = await getCollections();
  const patient = await users.findOne({ _id: oid });
  if (
    !patient ||
    patient.publicCardToken !== expectedCardToken ||
    !patient.doctorAccessPasswordHash ||
    patient.doctorPortalEnabled === false
  ) {
    return { ok: false, error: "Doctor Portal access has been disabled by the patient." };
  }

  const currentDtv = Number(patient.doctorTokenVersion) || 0;
  if ((Number(payload.dtv) || 0) !== currentDtv) {
    return { ok: false, error: "Doctor session was revoked. Please re-enter the new password." };
  }

  return {
    ok: true,
    patient,
    patientUserId: patient._id.toString(),
    doctor: {
      name: payload.doctorName || "Doctor",
      regNo: payload.doctorRegNo || "",
      clinic: payload.doctorClinic || "",
      specialty: payload.doctorSpecialty || "",
    },
  };
}

export async function requireDoctorSession(request, expectedCardToken) {
  const rawJwt = readDoctorCookieFromRequest(request);
  return verifyDoctorTokenForCard(rawJwt, expectedCardToken);
}
