import Link from "next/link";
import { Droplet, MapPin, ShieldAlert } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { getServerSession } from "@/server/auth.js";
import { getPublicBloodRequestById } from "@/server/services/publicReads.js";
import BloodShareActions from "./BloodShareActions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const result = await getPublicBloodRequestById(id, null);
  if (!result.ok || !result.request) {
    return {
      title: "Urgent Blood Request",
      robots: { index: false, follow: false },
    };
  }
  const r = result.request;
  const title = `Urgent ${r.bloodGroup} Blood Needed · ${r.hospitalName}`;
  const description = `${r.unitsNeeded} unit${r.unitsNeeded > 1 ? "s" : ""} needed at ${r.hospitalName} (${r.area}). Compatible groups: ${(r.compatibleGroups || []).join(", ")}.`;
  return {
    title,
    description,
    openGraph: { title, description },
    twitter: { title, description },
    robots: { index: false, follow: false },
  };
}

export default async function BloodShareCardPage({ params }) {
  const { id } = await params;
  const session = await getServerSession();
  const result = await getPublicBloodRequestById(id, session?.id || null);

  if (!result.ok || !result.request) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-emergency" />
          <h1 className="mt-3 font-display text-xl font-bold">Request Unavailable</h1>
          <p className="mt-1 text-sm text-muted">
            {result.error || "Blood request not found."}
          </p>
          <Link
            href="/community"
            className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            Open Blood Network
          </Link>
        </div>
      </div>
    );
  }

  const reqData = result.request;

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="mb-5 flex items-center justify-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-display text-base font-bold text-text"
        >
          <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          <span>
            Health<span className="text-primary">ORE</span>
          </span>
        </Link>
      </div>
      <div className="rounded-2xl border border-emergency/30 bg-surface p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emergency/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emergency">
              <Droplet className="h-3 w-3" /> {reqData.urgency} · {reqData.status}
            </span>
            <h1 className="mt-2 font-display text-2xl font-bold text-text">
              {reqData.bloodGroup} Blood Needed
            </h1>
            <p className="text-sm text-muted">
              {reqData.unitsNeeded} unit{reqData.unitsNeeded > 1 ? "s" : ""} for{" "}
              {reqData.patientName}
            </p>
          </div>
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-emergency font-display text-2xl font-extrabold text-white">
            {reqData.bloodGroup}
          </span>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <p className="flex items-center gap-2 text-text">
            <MapPin className="h-4 w-4 text-primary" />
            <span>
              <b>{reqData.hospitalName}</b> · {reqData.area}
            </span>
          </p>
          <p className="text-xs text-muted">
            <b className="text-text">Compatible Donor Groups:</b>{" "}
            {(reqData.compatibleGroups || []).join(", ")}
          </p>
          {reqData.notes && (
            <p className="rounded-lg bg-base p-3 text-xs text-muted">{reqData.notes}</p>
          )}
        </div>

        <BloodShareActions id={id} initialRequest={reqData} />
      </div>
    </div>
  );
}
