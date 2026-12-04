import Link from "next/link";
import { headers } from "next/headers";
import { after } from "next/server";
import { Phone, ShieldAlert } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import {
  getPublicCardByToken,
  recordCardScanAndNotify,
} from "@/server/services/publicReads.js";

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
      <Shell>
        <p className="font-display text-lg font-semibold text-emergency">Not available</p>
        <p className="mt-1 text-sm text-muted">{result.error || "Card not available"}</p>
      </Shell>
    );
  }

  after(async () => {
    await recordCardScanAndNotify(result.userId, ip, result.notifyOnScan);
  });

  const u = result.card;

  return (
    <Shell>
      <div className="rounded-2xl border border-emergency/40 bg-surface p-5">
        <p className="flex items-center gap-1.5 font-display text-xs uppercase tracking-widest text-emergency">
          <ShieldAlert className="h-3.5 w-3.5" /> HealthORE · Emergency Info
        </p>
        <div className="mt-2 flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <h1 className="font-display text-2xl font-bold">{u.name || "HealthORE Member"}</h1>
            {u.area && <p className="text-muted">{u.area}</p>}
          </div>
          {u.bloodGroup && (
            <div className="text-right">
              <p className="text-xs text-muted">Blood</p>
              <p className="font-display text-3xl font-extrabold text-emergency">{u.bloodGroup}</p>
            </div>
          )}
        </div>

        <Row label="Allergies" items={u.allergies} danger empty="None disclosed" />
        {u.conditions?.length > 0 && <Row label="Conditions" items={u.conditions} />}
        {u.medications?.length > 0 && <Row label="Medications" items={u.medications} />}

        {u.guardian && (u.guardian.name || u.guardian.phone) && (
          <div className="mt-3 border-t border-border pt-3 text-sm">
            <p className="text-xs uppercase tracking-wide text-muted">Parent / Guardian</p>
            <p className="mt-1 flex items-center justify-between">
              <span>{u.guardian.name || "Guardian"}</span>
              {u.guardian.phone && (
                <a
                  href={`tel:${u.guardian.phone.replace(/\s/g, "")}`}
                  className="font-semibold text-primary"
                >
                  {u.guardian.phone}
                </a>
              )}
            </p>
          </div>
        )}

        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs uppercase tracking-wide text-muted">Emergency Contacts</p>
          {!u.contacts || u.contacts.length === 0 ? (
            <p className="mt-1 text-sm text-muted">None disclosed</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {u.contacts.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <span>
                    {c.name}
                    {c.relation && <span className="text-muted"> ({c.relation})</span>}
                  </span>
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      className="font-semibold text-primary"
                    >
                      {c.phone}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4">
          <a
            href="tel:999"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emergency px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Phone className="h-4 w-4" /> Call National Emergency (999)
          </a>
        </div>

        <p className="mt-3 text-[11px] leading-snug text-muted">
          Self-reported emergency information shared via HealthORE. In an emergency, call local
          services (999).
        </p>
      </div>
    </Shell>
  );
}

function Shell({ children }) {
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
      {children}
    </div>
  );
}

function Row({ label, items = [], empty, danger }) {
  return (
    <div className="mt-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      {items.length === 0 ? (
        empty ? (
          <p className="mt-0.5 text-sm text-muted">{empty}</p>
        ) : null
      ) : (
        <p className={`mt-0.5 text-sm ${danger ? "font-medium text-emergency" : ""}`}>
          {items.join(", ")}
        </p>
      )}
    </div>
  );
}
