import Link from "next/link";
import { ShieldAlert, UsersRound } from "lucide-react";
import { getCareInviteByToken } from "@/server/services/publicReads.js";
import InviteAcceptActions from "./InviteAcceptActions";
import {
  PublicCardShell,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

export default async function InviteAcceptPage({ params }) {
  const { token } = await params;
  const result = await getCareInviteByToken(token);

  if (!result.ok || !result.invite) {
    return (
      <PublicCardShell maxWidth="max-w-lg">
        <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-slate-950 dark:text-white">
            Invite Invalid or Expired
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {result.error || "Invite not found or expired."}
          </p>
          <Link href="/dashboard" className="app-btn-primary mt-5 px-5 py-2.5 text-[13px]">
            Go to Dashboard
          </Link>
        </div>
      </PublicCardShell>
    );
  }

  const invite = result.invite;

  return (
    <PublicCardShell maxWidth="max-w-lg">
      <div className="app-panel-elevated relative overflow-hidden p-8 text-center">
        <SpecularTopLine />
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/80 dark:bg-indigo-950/80 dark:text-indigo-300">
          <UsersRound className="h-6 w-6" />
        </span>
        <h1 className="mt-4 font-landing-headline text-[23px] font-semibold tracking-[-0.025em] text-slate-950 dark:text-white">
          Care Circle Invitation
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">
          <strong className="font-semibold text-slate-950 dark:text-white">
            {invite.inviterName}
          </strong>{" "}
          invited you to join their Family Care Circle as{" "}
          <strong className="font-semibold capitalize text-slate-950 dark:text-white">
            {invite.relation}
          </strong>
          {invite.label ? ` (${invite.label})` : ""}.
        </p>

        <InviteAcceptActions token={token} accepted={invite.accepted} />
      </div>
    </PublicCardShell>
  );
}
