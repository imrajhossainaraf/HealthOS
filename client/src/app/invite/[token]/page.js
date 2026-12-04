import Link from "next/link";
import { ShieldAlert, UsersRound } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { getCareInviteByToken } from "@/server/services/publicReads.js";
import InviteAcceptActions from "./InviteAcceptActions";

export const dynamic = "force-dynamic";

export default async function InviteAcceptPage({ params }) {
  const { token } = await params;
  const result = await getCareInviteByToken(token);

  if (!result.ok || !result.invite) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-emergency" />
          <h1 className="mt-3 font-display text-xl font-bold">Invite Invalid or Expired</h1>
          <p className="mt-1 text-sm text-muted">
            {result.error || "Invite not found or expired."}
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const invite = result.invite;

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
      <div className="rounded-2xl border border-border bg-surface p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-family/10 text-family">
          <UsersRound className="h-6 w-6" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold">Care Circle Invitation</h1>
        <p className="mt-2 text-sm text-muted">
          <b className="text-text">{invite.inviterName}</b> invited you to join their Family Care
          Circle as <b className="capitalize text-text">{invite.relation}</b>
          {invite.label ? ` (${invite.label})` : ""}.
        </p>

        <InviteAcceptActions token={token} accepted={invite.accepted} />
      </div>
    </div>
  );
}
