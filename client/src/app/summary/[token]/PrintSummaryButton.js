"use client";

import { Printer } from "lucide-react";

export default function PrintSummaryButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="app-btn-primary px-3.5 py-1.5 text-[12px]"
    >
      <Printer className="h-3.5 w-3.5" />
      <span>Print Summary</span>
    </button>
  );
}
