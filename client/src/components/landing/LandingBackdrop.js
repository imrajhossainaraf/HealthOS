"use client";

/**
 * Serene, ultra-clean architectural backdrop inspired by Linear & Apple flagship pages.
 * Keeps the ground calm and formal so typography, glass surfaces, and product UI command focus.
 */
export default function LandingBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Restrained zenith optical veil */}
      <div className="landing-optical-veil absolute inset-0" />

      {/* Centered Linear-style soft horizon aurora behind the hero workspace */}
      <div
        className="backdrop-orb-a landing-orb-drift absolute -top-44 left-1/2 h-[540px] w-[900px] -translate-x-1/2 rounded-full opacity-55 blur-[130px] dark:opacity-32"
        style={{
          background:
            "radial-gradient(ellipse at 50% 42%, rgba(20, 184, 166, 0.24), rgba(99, 102, 241, 0.16) 46%, transparent 74%)",
        }}
      />

      {/* Quiet secondary depth bloom for lower orbital / carousel passage */}
      <div
        className="backdrop-orb-b absolute top-[46%] left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full opacity-35 blur-[140px] dark:opacity-20"
        style={{
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(99, 102, 241, 0.18), rgba(20, 184, 166, 0.12) 52%, transparent 76%)",
        }}
      />
    </div>
  );
}
