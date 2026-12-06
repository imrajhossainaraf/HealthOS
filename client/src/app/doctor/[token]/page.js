import { cookies } from "next/headers";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getCollections } from "@/server/db.js";
import { DOCTOR_COOKIE_NAME, verifyDoctorTokenForCard } from "@/server/doctorAuth.js";
import { buildPublicEmergencyCard } from "@/server/services/publicReads.js";
import DoctorPortalClient from "./DoctorPortalClient";
import {
  PublicCardShell,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

/**
 * QR-Based HealthOS Doctor Direct Connection Portal (/doctor/[token]).
 * No HealthOS account required: doctors enter the patient's exact authorized
 * password to unlock full clinical view + append-only prescription writing.
 */
export default async function DoctorPortalPage({ params }) {
  const { token: rawToken } = await params;
  const token = String(rawToken || "").trim();

  if (!token || token.length < 16) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="rose" />
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-zinc-950 dark:text-white">
            Invalid Patient QR Link
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            This QR Health Card link is invalid or has been revoked by the patient.
          </p>
        </div>
      </PublicCardShell>
    );
  }

  const { users, documents } = await getCollections();
  const patient = await users.findOne({ publicCardToken: token });
  if (!patient) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="rose" />
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-zinc-950 dark:text-white">
            Patient Card Not Found
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            This QR link may have been rotated by the patient. Ask the patient to open their latest Health ID QR.
          </p>
        </div>
      </PublicCardShell>
    );
  }

  const portalConfigured = Boolean(
    patient.doctorAccessPasswordHash && patient.doctorPortalEnabled !== false
  );
  const profileDoc = await documents.findOne({
    userId: patient._id.toString(),
    key: "healthos:profile",
  });
  const patientSummary = {
    name: profileDoc?.value?.name || patient.name || "HealthORE Patient",
    bloodGroup: profileDoc?.value?.bloodGroup || "",
  };

  if (!portalConfigured) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="blue" />
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-zinc-950 dark:text-white">
            Doctor Portal Not Enabled Yet
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            <strong>{patientSummary.name}</strong> has not set a Doctor Access Password yet. Ask
            them to open <strong>Personal Health ID → Doctor Portal Password</strong> in HealthORE
            to enable prescription writing.
          </p>
          <Link
            href={`/u/${encodeURIComponent(token)}`}
            className="app-btn-primary mt-5 px-5 py-2.5 text-[13px]"
          >
            View Emergency Health Card
          </Link>
        </div>
      </PublicCardShell>
    );
  }

  // Check if doctor already has an active scoped session cookie for this patient
  const cookieStore = await cookies();
  const rawJwt = cookieStore.get(DOCTOR_COOKIE_NAME)?.value || null;
  const session = rawJwt ? await verifyDoctorTokenForCard(rawJwt, token) : { ok: false };
  const initialRecord = session.ok
    ? await buildPublicEmergencyCard(session.patient, { bypassPrivacy: true })
    : null;

  return (
    <DoctorPortalClient
      token={token}
      patientSummary={patientSummary}
      initialAuthorized={session.ok}
      initialDoctor={session.ok ? session.doctor : null}
      initialRecord={initialRecord}
    />
  );
}
