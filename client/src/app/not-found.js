import Link from "next/link";
import { Compass, Siren } from "lucide-react";
import {
  BrandWordmark,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center">
      <div className="app-topbar-card mb-6 inline-flex items-center rounded-xl px-4 py-2">
        <BrandWordmark href="/" size="sm" />
      </div>

      <div className="app-panel-elevated relative w-full overflow-hidden p-8">
        <SpecularTopLine />
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-blue-500/20 bg-blue-600/[0.08] text-blue-600 dark:border-blue-400/25 dark:bg-blue-500/[0.14] dark:text-blue-400">
          <Compass className="h-6 w-6" strokeWidth={1.85} />
        </span>
        <p className="app-mono mt-4 font-landing-headline text-[44px] leading-none font-semibold text-blue-600 dark:text-blue-400">
          404
        </p>
        <h1 className="mt-2 font-landing-headline text-[22px] font-semibold tracking-[-0.025em] text-slate-950 dark:text-white">
          Page not found
        </h1>
        <p className="mt-1.5 text-[13.5px] text-slate-600 dark:text-slate-400">
          The page you&apos;re looking for doesn&apos;t exist or has moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/" className="app-btn-primary px-5 py-2.5 text-[13px]">
            Go home
          </Link>
          <Link href="/emergency" className="app-btn-danger-soft px-5 py-2.5 text-[13px]">
            <Siren className="h-3.5 w-3.5" />
            <span>Emergency SOS</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
