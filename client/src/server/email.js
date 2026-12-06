import "server-only";
// Email delivery for HealthOS. Uses Brevo HTTP API in prod (when BREVO_API_KEY
// is set), SMTP when SMTP_USER+SMTP_PASS are set, or a dev JSON transport that
// logs messages to the console. Lazy-initialized so env vars are read at runtime.
import nodemailer from "nodemailer";
import { getConfig } from "./config.js";

const globalMail =
  globalThis.__healthosMail || (globalThis.__healthosMail = { transport: null, key: "" });

function getMailEnv() {
  const smtpHost = process.env.SMTP_HOST || "";
  const smtpPort = process.env.SMTP_PORT || "";
  const smtpUser = process.env.SMTP_USER || "";
  const smtpPass = process.env.SMTP_PASS || "";
  const smtpFrom = process.env.SMTP_FROM || "";
  const brevoApiKey = process.env.BREVO_API_KEY || "";
  const senderName = process.env.EMAIL_FROM_NAME || "HealthOS";
  const from = smtpFrom || smtpUser || "HealthOS <no-reply@healthos.local>";
  const senderEmail = (smtpFrom || smtpUser || "no-reply@healthos.local")
    .replace(/.*<|>.*/g, "")
    .trim();

  return {
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    brevoApiKey,
    brevoConfigured: Boolean(brevoApiKey),
    smtpConfigured: Boolean(smtpUser && smtpPass),
    from,
    senderEmail,
    senderName,
  };
}

export function isEmailEnabled() {
  const env = getMailEnv();
  return env.brevoConfigured || env.smtpConfigured;
}

function getTransport(env) {
  const key = `${env.smtpHost}|${env.smtpPort}|${env.smtpUser}|${Boolean(env.smtpPass)}`;
  if (!globalMail.transport || globalMail.key !== key) {
    globalMail.key = key;
    if (env.smtpConfigured) {
      globalMail.transport = nodemailer.createTransport(
        env.smtpHost
          ? {
              host: env.smtpHost,
              port: Number(env.smtpPort) || 587,
              secure: Number(env.smtpPort) === 465,
              auth: { user: env.smtpUser, pass: env.smtpPass },
            }
          : {
              service: "gmail",
              auth: { user: env.smtpUser, pass: env.smtpPass },
            }
      );
    } else {
      globalMail.transport = nodemailer.createTransport({ jsonTransport: true });
    }
  }
  return globalMail.transport;
}

async function sendViaBrevo(env, { to, subject, text, html }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.brevoApiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: env.senderName, email: env.senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(`[email] Brevo send failed (${res.status}): ${detail.slice(0, 200)}`);
      return { sent: false, preview: null };
    }
    const data = await res.json().catch(() => ({}));
    return { sent: true, preview: data.messageId || null };
  } catch (err) {
    console.error("[email] Brevo send failed:", err?.name === "AbortError" ? "timeout" : err?.message || err);
    return { sent: false, preview: null };
  } finally {
    clearTimeout(timer);
  }
}

/** Send an email. Safe to await; resolves to { sent, preview } and never throws. */
export async function sendMail({ to, subject, text, html }) {
  if (!to) return { sent: false, preview: null };
  const env = getMailEnv();
  if (env.brevoConfigured) return sendViaBrevo(env, { to, subject, text, html });
  try {
    const transport = getTransport(env);
    const info = await transport.sendMail({ from: env.from, to, subject, text, html });
    if (!env.smtpConfigured && process.env.NODE_ENV !== "test") {
      console.log(`\n[email:dev] -> ${to}\n  subject: ${subject}\n  ${text || ""}\n`);
    }
    return { sent: true, preview: info.messageId || null };
  } catch (err) {
    console.error("[email] send failed:", err?.message || err);
    return { sent: false, preview: null };
  }
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderEmailLayout({ accent = "#0d9488", preheader = "", body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;">${esc(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px -16px rgba(15,23,42,0.25);">
        <tr><td style="background:${accent};padding:20px 28px;">
          <span style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.01em;">✚ HealthOS</span>
        </td></tr>
        <tr><td style="padding:28px;">${body}</td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #eef2f7;">
          <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
            HealthOS — community health &amp; emergency network. This is an automated message; please do not reply.
          </p>
        </td></tr>
      </table>
      <p style="max-width:560px;margin:14px auto 0;font-size:11px;color:#cbd5e1;text-align:center;">
        Bangladesh national emergency: <strong style="color:#94a3b8;">999</strong>
      </p>
    </td></tr>
  </table>
</body>
</html>`;
}

export async function sendOtpEmail(to, code) {
  const body = `
    <h1 style="margin:0 0 6px;font-size:20px;font-weight:700;">Verify your email</h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">Enter this code in HealthOS to confirm your address.</p>
    <div style="text-align:center;margin:0 0 20px;">
      <span style="display:inline-block;background:#eef2f7;border:1px solid #e2e8f0;border-radius:12px;padding:14px 28px;font-size:30px;font-weight:700;letter-spacing:8px;color:#0d9488;">${esc(code)}</span>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">This code expires in 15 minutes. If you didn't request it, you can safely ignore this email.</p>`;
  return sendMail({
    to,
    subject: "Your HealthOS verification code",
    text: `Your HealthOS verification code is ${code}. It expires in 15 minutes. If you didn't request this, ignore this email.`,
    html: renderEmailLayout({ accent: "#0d9488", preheader: `Your code is ${code}`, body }),
  });
}

export async function sendPasswordResetEmail(to, code) {
  const body = `
    <h1 style="margin:0 0 6px;font-size:20px;font-weight:700;">Reset your password</h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">Use this 6-digit code in HealthOS to choose a new password.</p>
    <div style="text-align:center;margin:0 0 20px;">
      <span style="display:inline-block;background:#eef2f7;border:1px solid #e2e8f0;border-radius:12px;padding:14px 28px;font-size:30px;font-weight:700;letter-spacing:8px;color:#0d9488;">${esc(code)}</span>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">This code expires in 15 minutes. If you didn't request a password reset, you can safely ignore this email.</p>`;
  return sendMail({
    to,
    subject: "Reset your HealthOS password",
    text: `Your HealthOS password reset code is ${code}. It expires in 15 minutes. If you didn't request this, ignore this email.`,
    html: renderEmailLayout({ accent: "#0d9488", preheader: `Your reset code is ${code}`, body }),
  });
}

export async function sendPrescriptionEmail(to, prescription = {}, { patientName = "" } = {}) {
  const meds = Array.isArray(prescription.medicines) ? prescription.medicines : [];
  const head = `
    <tr>
      <th align="left" style="padding:8px 0;border-bottom:2px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#94a3b8;">Medicine</th>
      <th align="left" style="padding:8px 0;border-bottom:2px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#94a3b8;">Dose</th>
      <th align="left" style="padding:8px 0;border-bottom:2px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#94a3b8;">When</th>
      <th align="left" style="padding:8px 0;border-bottom:2px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#94a3b8;">Time</th>
    </tr>`;
  const rows = meds
    .map(
      (m) => `
    <tr>
      <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#0f172a;">${esc(m.name)}</td>
      <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#475569;">${esc(m.dose || "—")}</td>
      <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#475569;">${esc([m.when, m.meal].filter(Boolean).join(" · ") || "—")}</td>
      <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:13px;font-weight:600;color:#0d9488;">${esc(m.time || "—")}</td>
    </tr>`
    )
    .join("");

  const body = `
    <div style="display:inline-block;background:#ccfbf1;color:#0d9488;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;padding:6px 12px;border-radius:999px;margin:0 0 14px;">℞ Prescription</div>
    <h1 style="margin:0 0 6px;font-size:21px;font-weight:700;line-height:1.3;">${esc(prescription.title || "Your prescription")}</h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
      ${patientName ? `For <strong>${esc(patientName)}</strong>. ` : ""}${prescription.date ? `Dated ${esc(prescription.date)}.` : ""}
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
      ${head}
      ${rows || `<tr><td colspan="4" style="padding:12px 0;font-size:13px;color:#94a3b8;">No medicines listed.</td></tr>`}
    </table>
    ${
      prescription.notes
        ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin:0 0 16px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;"><strong>Notes:</strong> ${esc(prescription.notes)}</p>
          </div>`
        : ""
    }
    <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
      Follow your doctor's guidance. This is a self-recorded schedule shared via HealthOS.
    </p>`;

  const textMeds = meds
    .map(
      (m) =>
        `- ${m.name}${m.dose ? ` (${m.dose})` : ""}${[m.when, m.meal].filter(Boolean).length ? ` — ${[m.when, m.meal].filter(Boolean).join(", ")}` : ""}${m.time ? ` at ${m.time}` : ""}`
    )
    .join("\n");

  return sendMail({
    to,
    subject: `Your HealthOS prescription${prescription.title ? ` — ${prescription.title}` : ""}`,
    text: `${prescription.title || "Your prescription"}${prescription.date ? ` (${prescription.date})` : ""}\n\n${textMeds || "No medicines listed."}${prescription.notes ? `\n\nNotes: ${prescription.notes}` : ""}`,
    html: renderEmailLayout({ accent: "#0d9488", preheader: "Your prescription schedule", body }),
  });
}

export async function sendSosEmail(to, alert, { relationship = "contact" } = {}) {
  const { siteUrl } = getConfig();
  const where =
    alert.area ||
    (alert.lat != null ? `${alert.lat.toFixed(4)}, ${alert.lng.toFixed(4)}` : "Location not shared");
  const mapLink =
    alert.lat != null
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${alert.lat},${alert.lng}`)}`
      : null;
  const detailsLink = alert.id ? `${siteUrl}/emergency/${encodeURIComponent(alert.id)}` : null;
  const snap = alert.medicalSnapshot || null;
  const bloodGroup = snap?.medical?.bloodGroup || "";
  const allergies = Array.isArray(snap?.medical?.allergies) ? snap.medical.allergies.join(", ") : "";
  const warnings = Array.isArray(snap?.safety?.criticalWarnings)
    ? snap.safety.criticalWarnings.join(", ")
    : "";
  const conditions = Array.isArray(snap?.medicalHistory?.conditions)
    ? snap.medicalHistory.conditions.join(", ")
    : "";
  const when = alert.createdAt
    ? new Date(alert.createdAt).toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  const row = (label, value) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;width:34%;vertical-align:top;">${esc(label)}</td>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#0f172a;">${value}</td>
    </tr>`;

  const body = `
    <div style="display:inline-block;background:#fee2e2;color:#e11d48;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;padding:6px 12px;border-radius:999px;margin:0 0 14px;">🚨 Emergency SOS</div>
    <h1 style="margin:0 0 6px;font-size:21px;font-weight:700;line-height:1.3;">${esc(alert.victim)} needs help</h1>
    <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
      A HealthOS emergency beacon was triggered near you. You're receiving this as their <strong>${esc(relationship)}</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
      ${row("Reason", esc(alert.reason))}
      ${row("Location", esc(where))}
      ${when ? row("Triggered", esc(when)) : ""}
      ${bloodGroup ? row("Blood Group", esc(bloodGroup)) : ""}
      ${allergies ? row("Allergies", esc(allergies)) : ""}
      ${warnings ? row("Critical Warnings", esc(warnings)) : ""}
      ${conditions ? row("Conditions", esc(conditions)) : ""}
    </table>
    <div style="text-align:center;margin:0 0 22px;">
      ${
        mapLink
          ? `<a href="${mapLink}" style="display:inline-block;background:#0d9488;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:10px;margin:4px;">📍 Open in Google Maps</a>`
          : ""
      }
      ${
        detailsLink
          ? `<a href="${detailsLink}" style="display:inline-block;background:#e11d48;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:10px;margin:4px;">View Live SOS & Medical Info</a>`
          : ""
      }
    </div>
    <div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;padding:14px 16px;">
      <p style="margin:0;font-size:13px;line-height:1.6;color:#9f1239;">
        Please reach out to them immediately. If this is life-threatening, call the national emergency line
        <strong style="font-size:15px;">999</strong> right away.
      </p>
    </div>`;

  return sendMail({
    to,
    subject: `🚨 Emergency alert: ${alert.victim} needs help`,
    text: `${alert.victim} triggered a HealthOS emergency SOS.
Reason: ${alert.reason}
Location: ${where}${when ? `\nTriggered: ${when}` : ""}${bloodGroup ? `\nBlood Group: ${bloodGroup}` : ""}${allergies ? `\nAllergies: ${allergies}` : ""}${warnings ? `\nCritical Warnings: ${warnings}` : ""}
${mapLink ? `Google Maps: ${mapLink}\n` : ""}${detailsLink ? `Live SOS Details: ${detailsLink}\n` : ""}You are receiving this as their ${relationship}. Please reach out, or call local emergency services (999).`,
    html: renderEmailLayout({
      accent: "#e11d48",
      preheader: `${alert.victim} triggered an emergency SOS — ${where}`,
      body,
    }),
  });
}
