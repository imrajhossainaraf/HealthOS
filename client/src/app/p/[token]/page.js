import { PhoneCall, ShieldAlert } from "lucide-react";
import { getPanicPreviewByToken } from "@/server/services/publicReads.js";
import PanicConfirmClient from "./PanicConfirmClient";
import {
  PublicCardShell,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

/**
 * Confirmation-gated panic link (/p/<panicToken>).
 * Opening the link validates the token on the server without triggering any
 * alerts (safe for crawlers & link previews).
 */
export default async function PanicLinkPage({ params }) {
  const { token } = await params;
  const preview = await getPanicPreviewByToken(token);

  return (
    <PublicCardShell maxWidth="max-w-md">
      {!preview.ok ? (
        <div className="app-panel-elevated relative overflow-hidden border-rose-500/35 p-6 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[19px] font-semibold text-slate-950 dark:text-white">
            Link unavailable
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {preview.error || "Invalid or revoked panic link"}
          </p>
          <a href="tel:999" className="app-btn-danger mt-5 w-full px-5 py-2.5 text-[13px]">
            <PhoneCall className="h-4 w-4" />
            <span>Call 999 directly</span>
          </a>
        </div>
      ) : (
        <PanicConfirmClient token={token} displayName={preview.displayName} />
      )}
    </PublicCardShell>
  );
}
