import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { getPanicPreviewByToken } from "@/server/services/publicReads.js";
import PanicConfirmClient from "./PanicConfirmClient";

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
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="mb-4 flex items-center justify-center">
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

      {!preview.ok ? (
        <div className="rounded-2xl border border-emergency/50 bg-surface p-6 text-center">
          <p className="font-display text-lg font-semibold text-emergency">Link unavailable</p>
          <p className="mt-1 text-sm text-muted">
            {preview.error || "Invalid or revoked panic link"}
          </p>
          <p className="mt-4 rounded-xl bg-emergency/10 px-4 py-3 text-sm font-medium text-emergency">
            In an emergency, call{" "}
            <a href="tel:999" className="underline">
              999
            </a>{" "}
            directly.
          </p>
        </div>
      ) : (
        <PanicConfirmClient token={token} displayName={preview.displayName} />
      )}
    </div>
  );
}
