"use client";

import { Printer } from "lucide-react";

export default function PrintSummaryButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white"
    >
      <Printer className="h-4 w-4" /> Print Summary
    </button>
  );
}
