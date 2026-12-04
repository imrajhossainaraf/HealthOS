"use client";

import Image from "next/image";
import { useState } from "react";
import {
  Activity,
  BadgeCheck,
  ChevronRight,
  ClipboardCheck,
  Mail,
} from "lucide-react";
import { waitlistApi } from "@/lib/api";
import SectionHeading from "@/components/landing/SectionHeading";

const INK = "text-slate-950 dark:text-white";
const SUB = "text-slate-600 dark:text-slate-400";
const TEAL = "text-teal-700 dark:text-teal-400";

function handleGlassMove(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export default function OrganizationsSection() {
  const [orgForm, setOrgForm] = useState({
    organization: "",
    orgType: "clinic",
    email: "",
  });
  const [orgState, setOrgState] = useState({
    busy: false,
    done: false,
    error: "",
  });

  const handleWaitlist = async (e) => {
    e.preventDefault();
    setOrgState({ busy: true, done: false, error: "" });
    try {
      await waitlistApi.join({
        organization: orgForm.organization.trim(),
        orgType: orgForm.orgType,
        email: orgForm.email.trim(),
      });
      setOrgState({ busy: false, done: true, error: "" });
      setOrgForm({ organization: "", orgType: "clinic", email: "" });
    } catch (err) {
      setOrgState({
        busy: false,
        done: false,
        error: err?.message || "Could not submit request. Please verify details.",
      });
    }
  };

  const inputCls = `w-full rounded-xl border border-slate-900/12 bg-white px-3.5 py-2.5 text-[14px] ${INK} placeholder:text-slate-400 transition-[border-color,background-color,box-shadow] duration-150 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/18 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#111520]`;

  return (
    <section id="organizations" className="scroll-mt-28 py-24 lg:py-32">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
        <SectionHeading
          accentLine="HealthORE for Organizations"
          mainLine="Deploy across your campus, clinic, or workplace"
          description="Dedicated workspaces for universities, hospitals, factories, and communities — routing SOS alerts to your internal medical or security team first."
        />

        <div
          onPointerMove={handleGlassMove}
          className="gsap-org-card lg-prism lg-glow mt-14 overflow-hidden rounded-[28px] border border-slate-900/[0.08] p-6 sm:p-8 lg:p-10 dark:border-white/[0.08]"
        >
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Architectural Column */}
            <div className="flex flex-col gap-5 lg:col-span-6">
              <div className="relative overflow-hidden rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08]">
                <Image
                  src="/images/carousel-campus-ops.jpg"
                  alt="Campus safety coordinator monitoring live SOS incidents on an interactive map"
                  width={960}
                  height={540}
                  sizes="(max-width: 1024px) 100vw, 560px"
                  className="h-56 w-full object-cover sm:h-64"
                />
                <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/18 bg-slate-950/65 px-3.5 py-2 text-white backdrop-blur-md">
                  <span className="text-[12px] font-medium">
                    Internal Dispatch Console · Real-Time GPS Pin
                  </span>
                  <span className="font-landing-mono text-[11px] font-medium text-teal-300">
                    SLA Logged
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { Icon: Activity, label: "Internal SOS Routing", detail: "Campus & security first" },
                  { Icon: BadgeCheck, label: "Bulk QR Cards", detail: "Zero-PII member IDs" },
                  { Icon: ClipboardCheck, label: "Audited SLA Logs", detail: "Timestamped handoffs" },
                ].map(({ Icon, label, detail }) => (
                  <div key={label} className="lg-inner rounded-xl p-3.5">
                    <Icon className={`mb-2 h-4.5 w-4.5 ${TEAL}`} strokeWidth={1.9} />
                    <span className={`block text-[12.5px] font-semibold ${INK}`}>{label}</span>
                    <span className={`mt-0.5 block text-[11.5px] ${SUB}`}>{detail}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Enterprise Request Form */}
            <div className="lg:col-span-6">
              <form
                onSubmit={handleWaitlist}
                className="lg-inner flex flex-col gap-4 rounded-2xl p-5 sm:p-7"
              >
                <div className="border-b border-slate-900/[0.07] pb-4 dark:border-white/[0.07]">
                  <h3 className={`font-landing-headline text-[19px] font-semibold tracking-[-0.02em] ${INK}`}>
                    Request Organization Early Access
                  </h3>
                  <p className={`mt-1 text-[13px] ${SUB}`}>
                    Share your organization details and our team will send workspace onboarding
                    instructions.
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-medium ${INK}`}>Organization name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g. Dhaka Central University"
                    value={orgForm.organization}
                    onChange={(e) =>
                      setOrgForm((f) => ({ ...f, organization: e.target.value }))
                    }
                    className={inputCls}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-medium ${INK}`}>Organization type</span>
                  <select
                    value={orgForm.orgType}
                    onChange={(e) =>
                      setOrgForm((f) => ({ ...f, orgType: e.target.value }))
                    }
                    className={inputCls}
                  >
                    <option
                      value="clinic"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      Clinic / Diagnostic Center
                    </option>
                    <option
                      value="hospital"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      Hospital
                    </option>
                    <option
                      value="campus"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      University / Campus
                    </option>
                    <option
                      value="workplace"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      Factory / Corporate Office
                    </option>
                    <option
                      value="community"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      Gated Community / NGO
                    </option>
                    <option
                      value="other"
                      className="bg-white text-slate-900 dark:bg-[#0d0f15] dark:text-slate-100"
                    >
                      Other Organization
                    </option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={`text-[12px] font-medium ${INK}`}>Work email</span>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      inputMode="email"
                      placeholder="safety@organization.org"
                      value={orgForm.email}
                      onChange={(e) =>
                        setOrgForm((f) => ({ ...f, email: e.target.value }))
                      }
                      className={`${inputCls} pl-10`}
                    />
                  </div>
                </label>

                {orgState.error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700 dark:text-rose-300"
                  >
                    {orgState.error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={orgState.busy}
                  className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-950 px-6 py-3 text-[13.5px] font-medium text-white transition-[background-color,transform,opacity] duration-150 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  <span>
                    {orgState.busy ? "Submitting request…" : "Request Early Access"}
                  </span>
                  {!orgState.busy && <ChevronRight className="h-4 w-4" />}
                </button>

                {orgState.done && (
                  <p
                    role="status"
                    className={`rounded-xl border border-teal-500/25 bg-teal-500/10 px-3.5 py-2.5 text-center text-[12.5px] font-medium ${TEAL}`}
                  >
                    Request received — onboarding details will be sent to your work email.
                  </p>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
