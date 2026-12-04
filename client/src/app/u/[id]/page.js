import { headers } from "next/headers";
import { after } from "next/server";
import { EyeOff, MapPin, Phone, ShieldAlert } from "lucide-react";
import {
  getPublicCardByToken,
  recordCardScanAndNotify,
} from "@/server/services/publicReads.js";
import {
  PublicCardShell,
  SpecularTopLine,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-dynamic";

/**
 * Public emergency info page — Server Component SSR destination of the
 * privacy-filtered QR code. Renders complete medical info on first byte
 * and logs/notifies the owner in Next.js `after()`.
 */
export default async function PublicUserPage({ params }) {
  const { id } = await params;
  const hdrs = await headers();
  const xff = hdrs.get("x-forwarded-for");
  const ip = xff ? xff.split(",")[0]?.trim() : hdrs.get("x-real-ip")?.trim() || "";

  const result = await getPublicCardByToken(id);

  if (!result.ok) {
    return (
      <PublicCardShell maxWidth="max-w-md">
        <div className="app-panel-elevated relative overflow-hidden p-6 text-center">
          <SpecularTopLine tone="rose" />
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-700 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-3 font-landing-headline text-[19px] font-semibold text-slate-950 dark:text-white">
            Card not available
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            {result.error || "This emergency QR card is disabled or has been rotated."}
          </p>
        </div>
      </PublicCardShell>
    );
  }

  after(async () => {
    await recordCardScanAndNotify(result.userId, ip, result.notifyOnScan);
  });

  const u = result.card;

  return (
    <PublicCardShell maxWidth="max-w-md">
      <article className="app-panel-elevated relative overflow-hidden border-rose-500/25 p-6">
        <SpecularTopLine tone="rose" />

        <div className="mb-5 flex items-start justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-landing-headline text-[22px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
                {u.name || "HealthORE Member"}
              </h1>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StatusBadge tone="rose" dot>
                Emergency Medical ID
              </StatusBadge>
              {u.area && (
                <span className="inline-flex items-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                  <MapPin className="h-3 w-3" />
                  {u.area}
                </span>
              )}
            </div>
          </div>

          {u.bloodGroup && (
            <div className="flex shrink-0 flex-col items-center rounded-xl border border-rose-500/30 bg-rose-600 px-3.5 py-1.5 text-white">
              <span className="text-[10px] font-semibold text-rose-100">
                Blood
              </span>
              <span className="app-mono font-landing-headline text-[22px] leading-tight font-bold text-white">
                {u.bloodGroup}
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="app-tile p-3.5">
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Allergies</p>
            <p className="mt-1 text-[13.5px] font-semibold text-zinc-950 dark:text-white">
              {u.allergies?.length ? u.allergies.join(", ") : "None disclosed"}
            </p>
          </div>
          <div className="app-tile p-3.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Identity Privacy
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400">
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
              NID &amp; Address Hidden
            </p>
          </div>
        </div>

        {u.conditions?.length > 0 && (
          <div className="app-inset mt-3 p-3.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Chronic Conditions
            </p>
            <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
              {u.conditions.join(", ")}
            </p>
          </div>
        )}

        {u.medications?.length > 0 && (
          <div className="app-inset mt-2.5 p-3.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Current Medications
            </p>
            <p className="mt-1 text-[13.5px] font-medium text-zinc-950 dark:text-zinc-100">
              {u.medications.join(", ")}
            </p>
          </div>
        )}

        {u.guardian && (u.guardian.name || u.guardian.phone) && (
          <div className="mt-4 border-t border-slate-200 pt-3.5 text-[13.5px] dark:border-[#263147]">
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
              Parent / Guardian
            </p>
            <p className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-medium text-slate-950 dark:text-white">
                {u.guardian.name || "Guardian"}
              </span>
              {u.guardian.phone && (
                <a
                  href={`tel:${u.guardian.phone.replace(/\s/g, "")}`}
                  className="app-mono text-[13px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  {u.guardian.phone}
                </a>
              )}
            </p>
          </div>
        )}

        <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-[#263147]">
          <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
            Emergency Contacts (ICE)
          </p>
          {!u.contacts || u.contacts.length === 0 ? (
            <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">None disclosed</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5 text-[13.5px]">
              {u.contacts.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <span className="text-slate-950 dark:text-white">
                    {c.name}
                    {c.relation && (
                      <span className="text-slate-500 dark:text-slate-400"> ({c.relation})</span>
                    )}
                  </span>
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      className="app-mono text-[13px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                    >
                      {c.phone}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5">
          <a href="tel:999" className="app-btn-danger w-full px-5 py-3 text-[13.5px]">
            <Phone className="h-4 w-4" />
            <span>Call National Emergency (999)</span>
          </a>
        </div>

        <p className="mt-3.5 text-center text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          Self-reported emergency information shared via HealthORE. In an emergency, call 999.
        </p>
      </article>
    </PublicCardShell>
  );
}
