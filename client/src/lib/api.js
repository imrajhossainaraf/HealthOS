"use client";

// Thin API client for the unified Next.js HealthOS backend (same-origin /api/*).
// Sends both the HttpOnly session cookie (same-origin) and Bearer token when present.

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

const TOKEN_KEY = "healthos:token";

export class ApiError extends Error {
  constructor(message, status, details, data) {
    super(message);
    this.status = status;
    this.details = details;
    this.data = data;
  }
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new CustomEvent("healthos:auth"));
}

export async function apiFetch(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      credentials: API_URL ? "include" : "same-origin",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Network error — is the server running?", 0);
  }

  const text = await res.text();
  const data = text ? safeJson(text) : null;

  if (!res.ok) {
    throw new ApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.details,
      data
    );
  }
  return data;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/* ---------------- Resource helpers ---------------- */

export const authApi = {
  register: (payload) => apiFetch("/api/auth/register", { method: "POST", body: payload, auth: false }),
  verifyOtp: (payload) => apiFetch("/api/auth/verify-otp", { method: "POST", body: payload, auth: false }),
  resendOtp: (email) => apiFetch("/api/auth/resend-otp", { method: "POST", body: { email }, auth: false }),
  login: (payload) => apiFetch("/api/auth/login", { method: "POST", body: payload, auth: false }),
  logout: () => apiFetch("/api/auth/logout", { method: "POST" }),
  forgotPassword: (email) => apiFetch("/api/auth/forgot-password", { method: "POST", body: { email }, auth: false }),
  resetPassword: (payload) => apiFetch("/api/auth/reset-password", { method: "POST", body: payload, auth: false }),
  changePassword: (payload) => apiFetch("/api/auth/change-password", { method: "POST", body: payload }),
  deleteAccount: (payload) => apiFetch("/api/auth/account", { method: "DELETE", body: payload }),
  exchangeOAuthCode: (code) => apiFetch("/api/auth/oauth/exchange", { method: "POST", body: { code }, auth: false }),
  me: () => apiFetch("/api/auth/me"),
  googleStatus: () => apiFetch("/api/auth/google/status", { auth: false }),
  googleUrl: () => `${API_URL}/api/auth/google`,
};

// Public emergency-card lookup + self-service privacy/token controls.
export const userApi = {
  byCardToken: (token) => apiFetch(`/api/users/card/${encodeURIComponent(token)}`, { auth: false }),
  cardMeta: () => apiFetch("/api/users/me/card-meta"),
  cardScans: () => apiFetch("/api/users/me/card-scans"),
  entitlements: () => apiFetch("/api/users/me/entitlements"),
  updateCardPrivacy: (cardPrivacy) => apiFetch("/api/users/me/card-privacy", { method: "PUT", body: cardPrivacy }),
  rotateTokens: (target = "both") => apiFetch("/api/users/me/rotate-tokens", { method: "POST", body: { target } }),
  updateLocation: ({ lat, lng }) => apiFetch("/api/users/location", { method: "POST", body: { lat, lng } }),
  updateTimezone: (timezone) => apiFetch("/api/users/me/timezone", { method: "PUT", body: { timezone } }),
  getDoctorAccess: () => apiFetch("/api/users/me/doctor-access"),
  updateDoctorAccess: (payload) =>
    apiFetch("/api/users/me/doctor-access", { method: "PUT", body: payload }),
  disableDoctorAccess: () =>
    apiFetch("/api/users/me/doctor-access", { method: "DELETE" }),
};

export const storeApi = {
  getAll: () => apiFetch("/api/store"),
  get: (key) => apiFetch(`/api/store/${encodeURIComponent(key)}`),
  put: (key, value) => apiFetch(`/api/store/${encodeURIComponent(key)}`, { method: "PUT", body: { value } }),
};

export const donorApi = {
  list: ({ group, area, availableOnly } = {}) => {
    const qs = new URLSearchParams();
    if (group && group !== "All") qs.set("group", group);
    if (area) qs.set("area", area);
    if (availableOnly) qs.set("availableOnly", "true");
    const q = qs.toString();
    return apiFetch(`/api/donors${q ? `?${q}` : ""}`);
  },
  create: (payload) => apiFetch("/api/donors", { method: "POST", body: payload }),
  updateAvailability: (id, available) =>
    apiFetch(`/api/donors/${encodeURIComponent(id)}`, { method: "PATCH", body: { available } }),
  remove: (id) =>
    apiFetch(`/api/donors/${encodeURIComponent(id)}`, { method: "DELETE" }),
  logDonation: (id) =>
    apiFetch(`/api/donors/${encodeURIComponent(id)}/log-donation`, { method: "POST" }),
  revealContact: (id) => apiFetch(`/api/donors/${encodeURIComponent(id)}/contact`, { method: "POST" }),
};

// Real-time Healthcare Places (Google Places API New exclusively).
export const placesApi = {
  status: () => apiFetch("/api/places/status", { auth: false }),
  nearby: ({ lat, lng, type = "all", radius = 8000, limit = 20, q = "", openNow = false }) => {
    const qs = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      type,
      radius: String(radius),
      limit: String(limit),
    });
    if (q) qs.set("q", q);
    if (openNow) qs.set("openNow", "true");
    return apiFetch(`/api/places/nearby?${qs.toString()}`, { auth: false });
  },
  geocode: (q) => apiFetch(`/api/places/geocode?q=${encodeURIComponent(q)}`, { auth: false }),
};

// Broadcast emergency alerts + confirmation-gated panic links.
export const alertApi = {
  list: () => apiFetch("/api/alerts"),
  previewPanic: (token) => apiFetch(`/api/alert/p/${encodeURIComponent(token)}`, { auth: false }),
  triggerPanic: (token, payload) =>
    apiFetch(`/api/alert/p/${encodeURIComponent(token)}`, { method: "POST", body: payload, auth: false }),
};

// Web Push subscription.
export const pushApi = {
  key: () => apiFetch("/api/push/key", { auth: false }),
  subscribe: (subscription, { sendWelcome = false } = {}) =>
    apiFetch("/api/push/subscribe", {
      method: "POST",
      body: { subscription, ...(sendWelcome ? { sendWelcome: true } : {}) },
    }),
  unsubscribe: (endpoint) =>
    apiFetch("/api/push/unsubscribe", { method: "POST", body: { endpoint } }),
  test: (endpoint) =>
    apiFetch("/api/push/test", {
      method: "POST",
      body: endpoint ? { endpoint } : {},
    }),
};

// Prescriptions — records sync via the store; this only emails a schedule.
export const prescriptionApi = {
  email: (prescription, to) =>
    apiFetch("/api/prescriptions/email", { method: "POST", body: { prescription, to } }),
};

// AI Health Copilot (OpenRouter-backed + offline safety checker).
export const aiApi = {
  status: () => apiFetch("/api/ai/status", { auth: false }),
  chat: ({ copilot = "assistant", messages, profile }) =>
    apiFetch("/api/ai/chat", { method: "POST", body: { copilot, messages, profile } }),
  checkSafety: ({ medicines, allergies, conditions }) =>
    apiFetch("/api/ai/check-safety", { method: "POST", body: { medicines, allergies, conditions } }),
  scanPrescription: ({ imageDataUrl, rawText }) =>
    apiFetch("/api/ai/scan-prescription", { method: "POST", body: { imageDataUrl, rawText } }),
  mediLens: ({ mode, imageDataUrl, rawText, lang, allergies, conditions, currentMedicines }) =>
    apiFetch("/api/ai/medilens", {
      method: "POST",
      body: { mode, imageDataUrl, rawText, lang, allergies, conditions, currentMedicines },
    }),
  recommendDoctor: (payload) =>
    apiFetch("/api/ai/recommend-doctor", { method: "POST", body: payload }),
};

// Vitals & medication adherence checklist.
export const vitalsApi = {
  list: ({ type, limit = 60, memberId } = {}) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (type) qs.set("type", type);
    if (memberId) qs.set("memberId", memberId);
    return apiFetch(`/api/vitals?${qs.toString()}`);
  },
  create: (payload) => apiFetch("/api/vitals", { method: "POST", body: payload }),
  remove: (id) => apiFetch(`/api/vitals/${encodeURIComponent(id)}`, { method: "DELETE" }),
  listDoses: (dateKey, memberId) => {
    const qs = new URLSearchParams();
    if (dateKey) qs.set("date", dateKey);
    if (memberId) qs.set("memberId", memberId);
    const q = qs.toString();
    return apiFetch(`/api/vitals/doses${q ? `?${q}` : ""}`);
  },
  logDose: (payload) => apiFetch("/api/vitals/doses", { method: "POST", body: payload }),
};

// 24-hour shareable doctor visit summaries.
export const summaryApi = {
  create: (payload) => apiFetch("/api/summaries", { method: "POST", body: payload }),
  getByToken: (token) => apiFetch(`/api/summaries/${encodeURIComponent(token)}`, { auth: false }),
};

// Family Care Circle invites, memberships & daily check-ins.
export const careCircleApi = {
  get: () => apiFetch("/api/care-circle"),
  createInvite: (payload) => apiFetch("/api/care-circle/invite", { method: "POST", body: payload }),
  previewInvite: (token) =>
    apiFetch(`/api/care-circle/invite/${encodeURIComponent(token)}`, { auth: false }),
  acceptInvite: (token) =>
    apiFetch(`/api/care-circle/invite/${encodeURIComponent(token)}/accept`, { method: "POST" }),
  checkIn: (payload) => apiFetch("/api/care-circle/checkin", { method: "POST", body: payload }),
  getMember: (id, dateKey) => {
    const qs = dateKey ? `?dateKey=${encodeURIComponent(dateKey)}` : "";
    return apiFetch(`/api/care-circle/members/${encodeURIComponent(id)}${qs}`);
  },
  removeMember: (id) =>
    apiFetch(`/api/care-circle/members/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const noakhaliHospitalsApi = {
  getBeds: (hospitalId) => {
    const qs = hospitalId ? `?hospitalId=${encodeURIComponent(hospitalId)}` : "";
    return apiFetch(`/api/noakhali-hospitals/beds${qs}`, { auth: false });
  },
  reportBeds: (payload) =>
    apiFetch("/api/noakhali-hospitals/beds", { method: "POST", body: payload }),
};

// Urgent Blood Requests + 1-click pledges.
export const bloodRequestApi = {
  list: ({ status = "open", group } = {}) => {
    const qs = new URLSearchParams({ status });
    if (group && group !== "All") qs.set("group", group);
    return apiFetch(`/api/blood-requests?${qs.toString()}`);
  },
  create: (payload) => apiFetch("/api/blood-requests", { method: "POST", body: payload }),
  getPublic: (id) => apiFetch(`/api/blood-requests/${encodeURIComponent(id)}`, { auth: false }),
  pledge: (id, payload = {}) =>
    apiFetch(`/api/blood-requests/${encodeURIComponent(id)}/pledge`, { method: "POST", body: payload }),
  setStatus: (id, status) =>
    apiFetch(`/api/blood-requests/${encodeURIComponent(id)}/status`, { method: "PATCH", body: { status } }),
};

// Organization early-access waitlist.
export const waitlistApi = {
  join: (payload) => apiFetch("/api/waitlist", { method: "POST", body: payload, auth: false }),
};

// Serverless staged SOS & responder coordination.
export const sosApi = {
  activate: (payload) => apiFetch("/api/alerts/sos", { method: "POST", body: payload }),
  getById: (id) => apiFetch(`/api/alerts/sos/${encodeURIComponent(id)}`),
  updateLocation: (id, payload) =>
    apiFetch(`/api/alerts/sos/${encodeURIComponent(id)}/location`, {
      method: "PATCH",
      body: payload,
    }),
  cancel: (id) => apiFetch(`/api/alerts/sos/${encodeURIComponent(id)}`, { method: "DELETE" }),
  respond: (id, payload) =>
    apiFetch(`/api/alerts/sos/${encodeURIComponent(id)}/respond`, {
      method: "POST",
      ...(payload ? { body: payload } : {}),
    }),
  updateResponderLocation: (id, payload) =>
    apiFetch(`/api/alerts/sos/${encodeURIComponent(id)}/responder-location`, {
      method: "PATCH",
      body: payload,
    }),
};

// Unified Navbar Notification Center.
export const notificationApi = {
  list: ({ limit = 30, category = "all" } = {}) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (category && category !== "all") qs.set("category", category);
    return apiFetch(`/api/notifications?${qs.toString()}`);
  },
  markRead: (id) => apiFetch("/api/notifications", { method: "PATCH", body: { id } }),
  markAllRead: () => apiFetch("/api/notifications", { method: "PATCH", body: { markAllRead: true } }),
  remove: (id) => apiFetch(`/api/notifications?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  clearRead: () => apiFetch("/api/notifications?clearRead=1", { method: "DELETE" }),
};

// Medical Documents Vault.
export const medicalDocApi = {
  list: ({ memberId } = {}) => {
    const qs = new URLSearchParams();
    if (memberId) qs.set("memberId", memberId);
    const q = qs.toString();
    return apiFetch(`/api/medical-documents${q ? `?${q}` : ""}`);
  },
  create: (payload) => apiFetch("/api/medical-documents", { method: "POST", body: payload }),
  remove: (id) => apiFetch(`/api/medical-documents/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

// Accountless QR-Based Doctor Portal (uses HttpOnly doctor session cookie).
export const doctorPortalApi = {
  auth: (token, payload) =>
    apiFetch(`/api/doctor/${encodeURIComponent(token)}/auth`, {
      method: "POST",
      body: payload,
      auth: false,
    }),
  logout: (token) =>
    apiFetch(`/api/doctor/${encodeURIComponent(token)}/auth`, {
      method: "DELETE",
      auth: false,
    }),
  records: (token) =>
    apiFetch(`/api/doctor/${encodeURIComponent(token)}/records`, { auth: false }),
  createPrescription: (token, payload) =>
    apiFetch(`/api/doctor/${encodeURIComponent(token)}/prescriptions`, {
      method: "POST",
      body: payload,
      auth: false,
    }),
  safetyCheck: (token, medicines) =>
    apiFetch(`/api/doctor/${encodeURIComponent(token)}/safety-check`, {
      method: "POST",
      body: { medicines },
      auth: false,
    }),
};

// Scheduled Medicine Reminders.
export const reminderApi = {
  checkDue: () => apiFetch("/api/reminders/check-due", { method: "POST" }),
};

// Serverless realtime volunteer presence.
export const realtimeApi = {
  setVolunteerPresence: (payload) => apiFetch("/api/realtime/volunteer", { method: "POST", body: payload }),
  listVolunteers: () => apiFetch("/api/realtime/volunteers"),
};

// Registered Doctors Directory & Appointments.
export const doctorDirectoryApi = {
  list: ({ q, specialty, mode, area, lat, lng } = {}) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (specialty && specialty !== "All") qs.set("specialty", specialty);
    if (mode && mode !== "all") qs.set("mode", mode);
    if (area) qs.set("area", area);
    if (typeof lat === "number" && typeof lng === "number") {
      qs.set("lat", String(lat));
      qs.set("lng", String(lng));
    }
    const query = qs.toString();
    return apiFetch(`/api/doctors${query ? `?${query}` : ""}`, { auth: false });
  },
  getById: (id, dateKey) =>
    apiFetch(
      `/api/doctors/${encodeURIComponent(id)}${dateKey ? `?date=${encodeURIComponent(dateKey)}` : ""}`,
      { auth: false }
    ),
  me: () => apiFetch("/api/doctors/me"),
  register: (payload) => apiFetch("/api/doctors", { method: "POST", body: payload }),
  updateMe: (payload) => apiFetch("/api/doctors/me", { method: "PUT", body: payload }),
  removeMe: () => apiFetch("/api/doctors/me", { method: "DELETE" }),
};

export const appointmentApi = {
  list: ({ role = "patient", memberId, status } = {}) => {
    const qs = new URLSearchParams({ role });
    if (memberId) qs.set("memberId", memberId);
    if (status && status !== "all") qs.set("status", status);
    return apiFetch(`/api/appointments?${qs.toString()}`);
  },
  create: (payload) => apiFetch("/api/appointments", { method: "POST", body: payload }),
  update: (id, payload) =>
    apiFetch(`/api/appointments/${encodeURIComponent(id)}`, { method: "PATCH", body: payload }),
};
