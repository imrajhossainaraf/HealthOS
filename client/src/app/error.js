"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <Link href="/" className="mb-8 inline-flex items-center gap-2 font-display text-base font-bold text-text">
        <BrandLogo className="h-6.5 w-auto shrink-0 object-contain" />
        <span>
          Health<span className="text-primary">ORE</span>
        </span>
      </Link>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-warning/10 text-warning">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h1 className="mt-4 font-display text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">
        An unexpected error occurred. Your saved data is safe.
      </p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white">
          Try again
        </button>
        <Link href="/" className="glass glass-hover rounded-xl px-5 py-2.5 text-sm font-semibold">
          Go home
        </Link>
      </div>
    </div>
  );
}
