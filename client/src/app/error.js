"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import {
  BrandWordmark,
  SpecularTopLine,
} from "@/components/ui/WorkspacePrimitives";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center">
      <div className="app-topbar-card mb-6 inline-flex items-center rounded-xl px-4 py-2">
        <BrandWordmark href="/" size="sm" />
      </div>

      <div className="app-panel-elevated relative w-full overflow-hidden p-8">
        <SpecularTopLine tone="rose" />
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-rose-500/25 bg-rose-600/[0.08] text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/[0.14] dark:text-rose-400">
          <AlertTriangle className="h-6 w-6" strokeWidth={1.85} />
        </span>
        <h1 className="mt-4 font-landing-headline text-[22px] font-semibold tracking-[-0.025em] text-slate-950 dark:text-white">
          Something went wrong
        </h1>
        <p className="mt-1.5 text-[13.5px] text-slate-600 dark:text-slate-400">
          An unexpected error occurred. Your saved health data remains safe.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={reset} className="app-btn-primary px-5 py-2.5 text-[13px]">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try again</span>
          </button>
          <Link href="/" className="app-btn-secondary px-5 py-2.5 text-[13px]">
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
