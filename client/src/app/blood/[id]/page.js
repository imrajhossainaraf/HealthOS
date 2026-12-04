import Link from "next/link";
import { Droplet, MapPin, ShieldAlert } from "lucide-react";
import { getServerSession } from "@/server/auth.js";
import { getPublicBloodRequestById } from "@/server/services/publicReads.js";
import BloodShareActions from "./BloodShareActions";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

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
  const description = `${r.unitsNeeded} unit${
    r.unitsNeeded > 1 ? "s" : ""
  } needed at ${r.hospitalName} (${r.area}). Compatible groups: ${(
    r.compatibleGroups || []
  ).join(", ")}.`;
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
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-slate-950 dark:text-white">
            Request Unavailable
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {result.error || "Blood request not found."}
          </p>
          <Link href="/community" className="app-btn-primary mt-5 px-5 py-2.5 text-[13px]">
            Open Blood Network
          </Link>
        </div>
      </PublicCardShell>
    );
  }

  const reqData = result.request;

  return (
    <PublicCardShell maxWidth="max-w-lg">
      <article className="app-panel-elevated relative overflow-hidden border-rose-500/25 p-6">
        <SpecularTopLine tone="rose" />

        <div className="mb-5 flex items-start justify-between gap-4 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
          <div className="min-w-0">
            <h1 className="font-landing-headline text-[23px] font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
              Urgent {reqData.bloodGroup} Blood Needed
            </h1>
            <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
              <span className="app-mono font-semibold text-zinc-950 dark:text-white">
                {reqData.unitsNeeded} unit{reqData.unitsNeeded > 1 ? "s" : ""}
              </span>{" "}
              for {reqData.patientName}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <StatusBadge tone={reqData.status === "open" ? "rose" : "blue"} dot>
                <Droplet className="h-3 w-3" /> {reqData.urgency} · {reqData.status}
              </StatusBadge>
            </div>
          </div>

          <span className="app-mono grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-rose-600 font-landing-headline text-[24px] font-bold text-white shadow-sm">
            {reqData.bloodGroup}
          </span>
        </div>

        <div className="mt-4 space-y-3 text-[13.5px]">
          <p className="flex items-center gap-2 text-slate-950 dark:text-white">
            <MapPin className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
            <span>
              <strong>{reqData.hospitalName}</strong> ·{" "}
              <span className="text-slate-500 dark:text-slate-400">{reqData.area}</span>
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            <strong className="font-medium text-slate-800 dark:text-slate-200">
              Compatible Donor Groups:
            </strong>
            {(reqData.compatibleGroups || []).map((g) => (
              <span
                key={g}
                className="app-mono rounded-md border border-slate-900/[0.08] bg-slate-950/[0.03] px-1.5 py-0.5 text-[11px] font-medium text-slate-800 dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-slate-200"
              >
                {g}
              </span>
            ))}
          </div>

          {reqData.notes && (
            <p className="app-inset p-3 text-[12.5px] text-slate-600 dark:text-slate-300">
              {reqData.notes}
            </p>
          )}
        </div>

        <BloodShareActions id={id} initialRequest={reqData} />
      </article>
    </PublicCardShell>
  );
}
