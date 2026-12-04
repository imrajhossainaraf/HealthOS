"use client";

import { usePathname } from "next/navigation";

/**
 * Route-aware architectural canvas:
 * - Landing page (`/`) retains its untouched optical veil.
 * - Internal workspaces, auth, and standalone pages use pure Gallery White (`#fafafa`)
 *   in Light mode and pure Luxury Obsidian Black (`#06070a`) in Dark mode, accented by
 *   a whisper-soft purple-to-blue zenith horizon light — zero neon cyan/teal fog.
 */
export default function AppBackground() {
  const pathname = usePathname();
  const isLanding = pathname === "/";

  if (isLanding) {
    return (
      <div
        aria-hidden="true"
        className="app-canvas pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="app-canvas-wash absolute inset-0" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="app-canvas-formal pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="app-canvas-horizon absolute inset-0" />
    </div>
  );
}
