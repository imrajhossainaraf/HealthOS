"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Droplet,
  Eye,
  HeartHandshake,
  LocateFixed,
  Phone,
  Share2,
  ShieldCheck,
  Siren,
} from "lucide-react";
import { useLocation } from "@/lib/location";
import { bloodRequestApi, donorApi, getToken } from "@/lib/api";
import { geocodeArea } from "@/lib/hospitals";
import { normalizePhone } from "@/lib/phone";
import { useToast } from "@/lib/toast";
import MapView from "@/components/MapView";
import {
  EmptyState,
  PageHeader,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/WorkspacePrimitives";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function CommunityPage() {
  const { push } = useToast();
  const [tab, setTab] = useState("requests");
  const [search, setSearch] = useState({ group: "All", area: "", availableOnly: true });
  const [donorForm, setDonorForm] = useState({ name: "", group: "O+", area: "", phone: "" });
  const { gpsCoords, center, request: requestLocation, loading: geoLoading } = useLocation();

  const [requests, setRequests] = useState([]);
  const [reqLoading, setReqLoading] = useState(true);
  const [reqForm, setReqForm] = useState({
    patientName: "",
    bloodGroup: "O+",
    unitsNeeded: 1,
    hospitalName: "",
    area: "",
    contactPhone: "",
    urgency: "urgent",
    notes: "",
  });
  const [postingReq, setPostingReq] = useState(false);

  const [serverDonors, setServerDonors] = useState(null);
  const [revealedPhones, setRevealedPhones] = useState({});
  const [revealingId, setRevealingId] = useState(null);
  const [busyActionId, setBusyActionId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(() => {
    setReqLoading(true);
    bloodRequestApi
      .list({ status: "all" })
      .then((r) => setRequests(r.requests || []))
      .catch(() => setRequests([]))
      .finally(() => setReqLoading(false));
  }, []);

  const loadServerDonors = useCallback(() => {
    donorApi
      .list({})
      .then((r) => setServerDonors(r.donors || []))
      .catch(() => setServerDonors(null));
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      loadRequests();
      loadServerDonors();
    });
  }, [loadRequests, loadServerDonors]);

  const postBloodRequest = async (e) => {
    e.preventDefault();
    if (!getToken()) {
      push({
        variant: "info",
        title: "Sign in required",
        body: "Sign in to broadcast a blood request.",
      });
      return;
    }
    setPostingReq(true);
    try {
      const payload = {
        ...reqForm,
        unitsNeeded: Number(reqForm.unitsNeeded) || 1,
        contactPhone: normalizePhone(reqForm.contactPhone) || reqForm.contactPhone.trim(),
        ...(gpsCoords ? { lat: gpsCoords.lat, lng: gpsCoords.lng } : {}),
      };
      const res = await bloodRequestApi.create(payload);
      push({
        variant: "success",
        title: `Urgent ${payload.bloodGroup} request live`,
        body: `Notified ${res.notifiedDonorsCount || 0} eligible compatible donor(s).`,
      });
      setReqForm({
        patientName: "",
        bloodGroup: "O+",
        unitsNeeded: 1,
        hospitalName: "",
        area: "",
        contactPhone: "",
        urgency: "urgent",
        notes: "",
      });
      loadRequests();
    } catch (err) {
      push({
        variant: "emergency",
        title: "Could not post request",
        body: err?.message || "Check fields.",
      });
    } finally {
      setPostingReq(false);
    }
  };

  const pledgeToDonate = async (id) => {
    try {
      await bloodRequestApi.pledge(id, {});
      push({
        variant: "success",
        title: "Thank you for pledging!",
        body: "The requester has been notified.",
      });
      loadRequests();
    } catch (err) {
      push({ variant: "emergency", title: "Pledge failed", body: err?.message || "Try again." });
    }
  };

  const updateReqStatus = async (id, status) => {
    try {
      await bloodRequestApi.setStatus(id, status);
      loadRequests();
    } catch (err) {
      push({ variant: "emergency", title: "Update failed", body: err?.message || "Try again." });
    }
  };

  const registerDonor = async () => {
    if (!donorForm.name.trim() || !donorForm.area.trim()) return;
    if (!getToken()) {
      push({
        variant: "info",
        title: "Sign in required",
        body: "Sign in to register as a blood donor.",
      });
      return;
    }

    setSubmitting(true);
    try {
      let lat = gpsCoords?.lat;
      let lng = gpsCoords?.lng;

      if (typeof lat !== "number" || typeof lng !== "number") {
        try {
          const geo = await geocodeArea(donorForm.area.trim());
          if (geo.results?.[0]) {
            lat = geo.results[0].lat;
            lng = geo.results[0].lng;
          }
        } catch {
          /* allow without coordinates */
        }
      }

      const payload = {
        name: donorForm.name.trim(),
        blood_group: donorForm.group,
        area: donorForm.area.trim(),
        phone: donorForm.phone ? normalizePhone(donorForm.phone) || donorForm.phone.trim() : "",
        ...(typeof lat === "number" && typeof lng === "number" ? { lat, lng } : {}),
      };

      await donorApi.create(payload);
      loadServerDonors();
      push({
        variant: "success",
        title: "Registered as a donor",
        body: `${payload.name} (${payload.blood_group}) is now listed in ${payload.area}.`,
      });
      setDonorForm({ name: "", group: "O+", area: "", phone: "" });
    } catch (err) {
      push({
        variant: "emergency",
        title: "Registration failed",
        body: err?.message || "Could not publish donor profile.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const revealContact = async (donorId) => {
    if (!donorId || revealingId) return;
    setRevealingId(donorId);
    try {
      const res = await donorApi.revealContact(donorId);
      setRevealedPhones((prev) => ({ ...prev, [donorId]: res.phone || "No phone listed" }));
    } catch (err) {
      push({
        variant: "emergency",
        title: "Unable to reveal contact",
        body: err?.message || "Try again shortly.",
      });
    } finally {
      setRevealingId(null);
    }
  };

  const toggleAvailability = async (donor) => {
    setBusyActionId(donor.id);
    try {
      await donorApi.updateAvailability(donor.id, !donor.available);
      loadServerDonors();
    } catch (err) {
      push({ variant: "emergency", title: "Update failed", body: err?.message || "Try again." });
    } finally {
      setBusyActionId(null);
    }
  };

  const logDonation = async (donorId) => {
    setBusyActionId(donorId);
    try {
      await donorApi.logDonation(donorId);
      loadServerDonors();
      push({
        variant: "success",
        title: "Donation logged",
        body: "90-day safe recovery cooldown started and listing paused automatically.",
      });
    } catch (err) {
      push({ variant: "emergency", title: "Could not log", body: err?.message || "Try again." });
    } finally {
      setBusyActionId(null);
    }
  };

  const removeDonor = async (donorId) => {
    setBusyActionId(donorId);
    try {
      await donorApi.remove(donorId);
      loadServerDonors();
      push({ variant: "info", title: "Listing removed", body: "Your donor listing was deleted." });
    } catch (err) {
      push({ variant: "emergency", title: "Delete failed", body: err?.message || "Try again." });
    } finally {
      setBusyActionId(null);
    }
  };

  const filteredDonors = useMemo(() => {
    const base = serverDonors || [];
    return base.filter(
      (d) =>
        (!search.availableOnly || (d.available && d.eligible !== false) || d.isOwner) &&
        (search.group === "All" || d.group === search.group) &&
        (search.area.trim() === "" ||
          d.area.toLowerCase().includes(search.area.trim().toLowerCase()))
    );
  }, [serverDonors, search]);

  const donorMarkers = filteredDonors
    .filter((d) => typeof d.lat === "number" && typeof d.lng === "number")
    .map((d) => ({
      lat: d.lat,
      lng: d.lng,
      color: d.available && d.eligible !== false ? "emergency" : "muted",
      popup: `${d.name} · ${d.group} · ${d.area}${d.available ? "" : " (paused)"}`,
    }));

  const mapCenter = gpsCoords
    ? [gpsCoords.lat, gpsCoords.lng]
    : donorMarkers[0]
    ? [donorMarkers[0].lat, donorMarkers[0].lng]
    : center;

  const openRequestsCount = requests.filter((r) => r.status === "open").length;

  return (
    <div className="mx-auto max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-7">
      <PageHeader
        title="Blood Rescue Network"
        meta={
          <StatusBadge tone="rose" mono>
            90-Day Recovery Guard
          </StatusBadge>
        }
        description="Broadcast urgent compatible blood requests, pledge to donate, or find verified local donors with audited phone privacy."
        actions={
          <div role="tablist" aria-label="Blood Network views" className="app-pill-tabs w-full md:w-auto">
            <button
              role="tab"
              type="button"
              aria-selected={tab === "requests"}
              data-active={tab === "requests"}
              onClick={() => setTab("requests")}
              className="app-pill-tab flex-1 justify-center md:flex-none"
            >
              <Siren className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <span>Urgent Requests</span>
              <span className="app-mono text-[11px] opacity-75">({openRequestsCount})</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={tab === "donors"}
              data-active={tab === "donors"}
              onClick={() => setTab("donors")}
              className="app-pill-tab flex-1 justify-center md:flex-none"
            >
              <Droplet className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Donor Directory</span>
            </button>
          </div>
        }
      />

      {tab === "requests" ? (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-6 lg:grid-cols-12">
          <section className="min-w-0 space-y-3.5 lg:col-span-7">
            {reqLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="app-panel h-40 animate-pulse" />
                ))}
              </div>
            ) : requests.length === 0 ? (
              <EmptyState
                icon={Droplet}
                iconTone="rose"
                title="No active blood requests"
                description="Use the form on the right if a patient urgently needs compatible blood donors nearby."
              />
            ) : (
              requests.map((r) => {
                const shareUrl =
                  typeof window !== "undefined"
                    ? `${window.location.origin}/blood/${r.id}`
                    : `/blood/${r.id}`;
                return (
                  <article key={r.id} className="app-panel p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <span className="app-mono grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/[0.08] font-landing-headline text-[18px] font-bold text-rose-600 dark:text-rose-400">
                          {r.bloodGroup}
                        </span>
                        <div>
                          <p className="font-landing-headline text-[15.5px] font-semibold text-slate-900 dark:text-slate-50">
                            {r.patientName} ·{" "}
                            <span className="app-mono">
                              {r.unitsNeeded} unit{r.unitsNeeded > 1 ? "s" : ""}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                            {r.hospitalName} · {r.area}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        tone={
                          r.status !== "open"
                            ? "emerald"
                            : r.urgency === "critical"
                            ? "solidRose"
                            : "amber"
                        }
                      >
                        {r.status !== "open" ? r.status : r.urgency}
                      </StatusBadge>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                      <span>Compatible donors:</span>
                      {(r.compatibleGroups || []).map((g) => (
                        <span
                          key={g}
                          className="app-mono rounded-md border border-slate-900/[0.08] bg-slate-950/[0.03] px-1.5 py-0.5 text-[11px] font-medium text-slate-800 dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-slate-200"
                        >
                          {g}
                        </span>
                      ))}
                    </div>

                    {r.notes && (
                      <p className="app-inset mt-3 px-3 py-2 text-[12.5px] text-slate-600 dark:text-slate-300">
                        {r.notes}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {r.status === "open" && !r.isOwner && !r.userPledged && (
                        <button
                          type="button"
                          onClick={() => pledgeToDonate(r.id)}
                          className="app-btn-danger px-3.5 py-1.5 text-[12px]"
                        >
                          <HeartHandshake className="h-3.5 w-3.5" />
                          <span>I Can Donate</span>
                        </button>
                      )}
                      {r.userPledged && (
                        <StatusBadge tone="emerald">
                          <CheckCircle2 className="h-3 w-3" /> Pledged
                        </StatusBadge>
                      )}
                      <a
                        href={`tel:${r.contactPhone}`}
                        className="app-btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span className="app-mono">{r.contactPhone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(shareUrl).catch(() => {});
                          push({
                            variant: "success",
                            title: "Share link copied",
                            body: "Share on WhatsApp or family groups.",
                          });
                        }}
                        className="app-btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Share Card</span>
                      </button>
                      <Link
                        href={`/blood/${r.id}`}
                        className="inline-flex items-center gap-1 px-1.5 text-[12px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Share2 className="h-3 w-3" />
                        <span>Public view</span>
                      </Link>
                      {r.isOwner && r.status === "open" && (
                        <button
                          type="button"
                          onClick={() => updateReqStatus(r.id, "fulfilled")}
                          className="app-btn-secondary border-emerald-600/30 px-3 py-1.5 text-[12px] text-emerald-800 sm:ml-auto dark:border-emerald-400/30 dark:text-emerald-300"
                        >
                          Mark Fulfilled ({r.pledgesCount} pledge{r.pledgesCount === 1 ? "" : "s"})
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <form onSubmit={postBloodRequest} className="app-panel h-fit min-w-0 overflow-hidden p-4.5 sm:p-5 lg:col-span-5">
            <PanelHeader
              icon={Siren}
              iconTone="rose"
              band="rose"
              title="Post Urgent Blood Request"
              subtitle="Matches and alerts eligible compatible donors outside a 90-day recovery cooldown."
            />
            <div className="grid gap-2.5">
              <input
                required
                className="app-input"
                placeholder="Patient name or case label"
                value={reqForm.patientName}
                onChange={(e) => setReqForm({ ...reqForm, patientName: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  className="app-select app-mono"
                  value={reqForm.bloodGroup}
                  onChange={(e) => setReqForm({ ...reqForm, bloodGroup: e.target.value })}
                >
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  max="10"
                  className="app-input app-mono"
                  placeholder="Units"
                  value={reqForm.unitsNeeded}
                  onChange={(e) => setReqForm({ ...reqForm, unitsNeeded: e.target.value })}
                />
              </div>
              <input
                required
                className="app-input"
                placeholder="Hospital name"
                value={reqForm.hospitalName}
                onChange={(e) => setReqForm({ ...reqForm, hospitalName: e.target.value })}
              />
              <input
                required
                className="app-input"
                placeholder="Area / City"
                value={reqForm.area}
                onChange={(e) => setReqForm({ ...reqForm, area: e.target.value })}
              />
              <input
                required
                className="app-input app-mono"
                placeholder="Attendant phone (+880...)"
                value={reqForm.contactPhone}
                onChange={(e) => setReqForm({ ...reqForm, contactPhone: e.target.value })}
              />
              <select
                className="app-select"
                value={reqForm.urgency}
                onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}
              >
                <option value="critical">Critical (Immediate)</option>
                <option value="urgent">Urgent (Within 24h)</option>
                <option value="scheduled">Scheduled Surgery</option>
              </select>
              <textarea
                rows={2}
                className="app-textarea"
                placeholder="Ward / bed number or notes (optional)"
                value={reqForm.notes}
                onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
              />
            </div>
            <button
              type="submit"
              disabled={postingReq}
              className="app-btn-danger mt-4 w-full px-5 py-2.5 text-[13px]"
            >
              {postingReq ? "Broadcasting…" : "Broadcast Blood Request"}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-6 lg:grid-cols-12">
          <section className="app-panel min-w-0 overflow-hidden p-4.5 sm:p-5 lg:col-span-7">
            <PanelHeader
              icon={Droplet}
              iconTone="rose"
              band="rose"
              title="Verified Donor Directory"
              subtitle="Coarse neighborhood pins with masked phone numbers until audited reveal."
              action={
                <StatusBadge tone="rose" mono>
                  {filteredDonors.length} donor{filteredDonors.length === 1 ? "" : "s"}
                </StatusBadge>
              }
            />

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                value={search.group}
                onChange={(e) => setSearch((s) => ({ ...s, group: e.target.value }))}
                aria-label="Filter blood group"
                className="app-select app-mono sm:w-auto"
              >
                <option>All</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <button
                type="button"
                aria-pressed={search.availableOnly}
                onClick={() =>
                  setSearch((s) => ({ ...s, availableOnly: !s.availableOnly }))
                }
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-[12px] font-medium transition-colors sm:order-3 sm:px-3.5 ${
                  search.availableOnly
                    ? "border-blue-500/35 bg-blue-500/[0.1] text-blue-700 dark:border-blue-400/35 dark:bg-blue-500/[0.15] dark:text-blue-300"
                    : "border-black/[0.09] bg-white text-zinc-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Eligible only</span>
              </button>
              <input
                value={search.area}
                onChange={(e) => setSearch((s) => ({ ...s, area: e.target.value }))}
                placeholder="Search area or district…"
                className="app-input col-span-2 min-w-0 sm:order-2 sm:min-w-[10rem] sm:flex-1"
              />
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.09]">
              <MapView
                markers={donorMarkers}
                you={gpsCoords}
                center={mapCenter}
                height={300}
                zoom={11}
              />
            </div>

            <div className="mt-4 space-y-2.5">
              {serverDonors === null ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="app-inset h-16 animate-pulse" />
                  ))}
                </div>
              ) : filteredDonors.length === 0 ? (
                <EmptyState
                  icon={Droplet}
                  iconTone="rose"
                  title="No matching donors yet"
                  description="Register on the right to help neighbors find compatible blood safely."
                />
              ) : (
                filteredDonors.map((d) => {
                  const revealed = revealedPhones[d.id];
                  return (
                    <div
                      key={d.id}
                      className="app-inset flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-[13px]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="app-mono rounded-lg border border-rose-500/25 bg-rose-500/[0.08] px-2.5 py-1 text-[12.5px] font-bold text-rose-600 dark:text-rose-400">
                          {d.group}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-semibold text-slate-950 dark:text-white">
                              {d.name}
                            </p>
                            {!d.available && <StatusBadge tone="neutral">Paused</StatusBadge>}
                            {d.eligible === false && (
                              <StatusBadge tone="amber" mono>
                                Cooldown until {d.nextEligibleDate}
                              </StatusBadge>
                            )}
                          </div>
                          <p className="app-mono mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                            {d.area}
                            {d.hasPhone && ` · ${revealed || d.phone}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {d.hasPhone && !revealed && (
                          <button
                            type="button"
                            onClick={() => revealContact(d.id)}
                            disabled={revealingId === d.id}
                            className="app-btn-secondary px-3 py-1.5 text-[11.5px]"
                          >
                            <Eye className="h-3 w-3" />
                            <span>{revealingId === d.id ? "Revealing…" : "Reveal phone"}</span>
                          </button>
                        )}
                        {revealed && revealed !== "No phone listed" && (
                          <a
                            href={`tel:${revealed.replace(/\s/g, "")}`}
                            className="app-btn-primary px-3 py-1.5 text-[11.5px]"
                          >
                            <Phone className="h-3 w-3" />
                            <span>Call</span>
                          </a>
                        )}
                        {d.isOwner && (
                          <>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => logDonation(d.id)}
                              className="app-btn-secondary px-2.5 py-1.5 text-[11.5px]"
                            >
                              Log Donation (90d)
                            </button>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => toggleAvailability(d)}
                              className="app-btn-secondary px-2.5 py-1.5 text-[11.5px]"
                            >
                              {d.available ? "Pause" : "Resume"}
                            </button>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => removeDonor(d.id)}
                              className="app-btn-danger-soft px-2.5 py-1.5 text-[11.5px]"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="app-panel h-fit min-w-0 overflow-hidden p-4.5 sm:p-5 lg:col-span-5">
            <PanelHeader
              icon={HeartHandshake}
              iconTone="teal"
              band="teal"
              title="Register as a Blood Donor"
              subtitle="Uses coarse privacy pins and keeps your phone number masked until an authenticated reveal."
            />
            <div className="grid gap-2.5">
              <input
                className="app-input"
                placeholder="Full name"
                value={donorForm.name}
                onChange={(e) => setDonorForm({ ...donorForm, name: e.target.value })}
              />
              <select
                className="app-select app-mono"
                value={donorForm.group}
                onChange={(e) => setDonorForm({ ...donorForm, group: e.target.value })}
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <input
                className="app-input"
                placeholder="Area / District (e.g. Dhanmondi, Dhaka)"
                value={donorForm.area}
                onChange={(e) => setDonorForm({ ...donorForm, area: e.target.value })}
              />
              <input
                className="app-input app-mono"
                placeholder="Phone (+880 1XXX-XXXXXX)"
                value={donorForm.phone}
                onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={registerDonor}
                className="app-btn-danger flex-1 px-4 py-2.5 text-[13px]"
              >
                {submitting ? "Publishing…" : "Register as donor"}
              </button>
              <button
                type="button"
                onClick={requestLocation}
                className="app-btn-secondary px-3.5 py-2.5 text-[12.5px]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>{geoLoading ? "Locating…" : gpsCoords ? "GPS set" : "Use GPS"}</span>
              </button>
            </div>

            {gpsCoords && (
              <p className="app-mono mt-2.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                Coarse pin ready (~{gpsCoords.lat.toFixed(2)}, {gpsCoords.lng.toFixed(2)})
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
