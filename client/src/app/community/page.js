"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Droplet, HeartHandshake, LocateFixed, Phone, Share2, Siren } from "lucide-react";
import { useLocation } from "@/lib/location";
import { bloodRequestApi, donorApi, getToken } from "@/lib/api";
import { geocodeArea } from "@/lib/hospitals";
import { normalizePhone } from "@/lib/phone";
import { useToast } from "@/lib/toast";
import MapView from "@/components/MapView";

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
      push({ variant: "info", title: "Sign in required", body: "Sign in to broadcast a blood request." });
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
      push({ variant: "emergency", title: "Could not post request", body: err?.message || "Check fields." });
    } finally {
      setPostingReq(false);
    }
  };

  const pledgeToDonate = async (id) => {
    try {
      await bloodRequestApi.pledge(id, {});
      push({ variant: "success", title: "Thank you for pledging!", body: "The requester has been notified." });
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
      push({ variant: "info", title: "Sign in required", body: "Sign in to register as a blood donor." });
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
      push({ variant: "emergency", title: "Unable to reveal contact", body: err?.message || "Try again shortly." });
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
        (search.area.trim() === "" || d.area.toLowerCase().includes(search.area.trim().toLowerCase()))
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Blood Network</h1>
          <p className="mt-1 text-sm text-muted">
            Broadcast urgent compatible blood requests, pledge to donate, or find verified local donors.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab("requests")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === "requests" ? "bg-emergency text-white" : "text-muted hover:text-text"
            }`}
          >
            <Siren className="h-3.5 w-3.5" /> Urgent Requests ({requests.filter((r) => r.status === "open").length})
          </button>
          <button
            type="button"
            onClick={() => setTab("donors")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === "donors" ? "bg-primary text-white" : "text-muted hover:text-text"
            }`}
          >
            <Droplet className="h-3.5 w-3.5" /> Donor Directory
          </button>
        </div>
      </div>

      {tab === "requests" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="space-y-3">
            {reqLoading ? (
              <p className="text-sm text-muted">Loading urgent requests…</p>
            ) : requests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted">
                No active blood requests right now. Use the form on the right if someone urgently needs blood.
              </div>
            ) : (
              requests.map((r) => {
                const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/blood/${r.id}` : `/blood/${r.id}`;
                return (
                  <article key={r.id} className="rounded-2xl border border-border bg-surface p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-12 w-12 place-items-center rounded-xl bg-emergency/10 font-display text-lg font-extrabold text-emergency">
                          {r.bloodGroup}
                        </span>
                        <div>
                          <p className="font-display text-base font-bold text-text">
                            {r.patientName} · {r.unitsNeeded} unit{r.unitsNeeded > 1 ? "s" : ""}
                          </p>
                          <p className="text-xs text-muted">
                            {r.hospitalName} · {r.area}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            r.status !== "open"
                              ? "bg-success/10 text-success"
                              : r.urgency === "critical"
                              ? "bg-emergency text-white"
                              : "bg-warning/15 text-warning"
                          }`}
                        >
                          {r.status !== "open" ? r.status : r.urgency}
                        </span>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-muted">
                      <span className="font-medium text-text">Compatible donor groups:</span>{" "}
                      {(r.compatibleGroups || []).join(", ")}
                    </p>
                    {r.notes && <p className="mt-1 text-xs text-muted">{r.notes}</p>}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {r.status === "open" && !r.isOwner && !r.userPledged && (
                        <button
                          type="button"
                          onClick={() => pledgeToDonate(r.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emergency px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <HeartHandshake className="h-3.5 w-3.5" /> I Can Donate
                        </button>
                      )}
                      {r.userPledged && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-semibold text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Pledged
                        </span>
                      )}
                      <a
                        href={`tel:${r.contactPhone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-base px-3 py-1.5 text-xs font-medium text-text"
                      >
                        <Phone className="h-3.5 w-3.5 text-primary" /> {r.contactPhone}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(shareUrl);
                          push({ variant: "success", title: "Share link copied", body: "Share on WhatsApp or family groups." });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-base px-3 py-1.5 text-xs font-medium text-text"
                      >
                        <Copy className="h-3 w-3" /> Share Card
                      </button>
                      <Link href={`/blood/${r.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                        <Share2 className="h-3 w-3" /> Public view
                      </Link>
                      {r.isOwner && r.status === "open" && (
                        <button
                          type="button"
                          onClick={() => updateReqStatus(r.id, "fulfilled")}
                          className="ml-auto rounded-lg border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success"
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

          <form onSubmit={postBloodRequest} className="glass h-fit rounded-2xl p-5">
            <h2 className="font-display text-base font-semibold">Post Urgent Blood Request</h2>
            <p className="mt-1 text-xs text-muted">
              Automatically matches and alerts eligible compatible donors not in a 90-day cooldown.
            </p>
            <div className="mt-4 grid gap-2.5">
              <input required className={inp} placeholder="Patient name or case label" value={reqForm.patientName} onChange={(e) => setReqForm({ ...reqForm, patientName: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className={inp} value={reqForm.bloodGroup} onChange={(e) => setReqForm({ ...reqForm, bloodGroup: e.target.value })}>
                  {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
                </select>
                <input type="number" min="1" max="10" className={inp} placeholder="Units" value={reqForm.unitsNeeded} onChange={(e) => setReqForm({ ...reqForm, unitsNeeded: e.target.value })} />
              </div>
              <input required className={inp} placeholder="Hospital name" value={reqForm.hospitalName} onChange={(e) => setReqForm({ ...reqForm, hospitalName: e.target.value })} />
              <input required className={inp} placeholder="Area / City" value={reqForm.area} onChange={(e) => setReqForm({ ...reqForm, area: e.target.value })} />
              <input required className={inp} placeholder="Attendant phone (+880...)" value={reqForm.contactPhone} onChange={(e) => setReqForm({ ...reqForm, contactPhone: e.target.value })} />
              <select className={inp} value={reqForm.urgency} onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}>
                <option value="critical">Critical (Immediate)</option>
                <option value="urgent">Urgent (Within 24h)</option>
                <option value="scheduled">Scheduled Surgery</option>
              </select>
              <textarea rows={2} className={inp} placeholder="Ward / bed number or notes (optional)" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} />
            </div>
            <button type="submit" disabled={postingReq} className="mt-4 w-full rounded-xl bg-emergency px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              {postingReq ? "Broadcasting…" : "Broadcast Blood Request"}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="glass rounded-2xl p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display font-semibold">
              <Droplet className="h-4 w-4 text-emergency" /> Donor Directory
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={search.group}
                onChange={(e) => setSearch((s) => ({ ...s, group: e.target.value }))}
                className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option>All</option>
                {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
              </select>
              <input
                value={search.area}
                onChange={(e) => setSearch((s) => ({ ...s, area: e.target.value }))}
                placeholder="Search area or district…"
                className="min-w-[10rem] flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={search.availableOnly}
                  onChange={(e) => setSearch((s) => ({ ...s, availableOnly: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Eligible &amp; available only</span>
              </label>
            </div>

            <div className="mt-4">
              <MapView markers={donorMarkers} you={gpsCoords} center={mapCenter} height={300} zoom={11} />
              <p className="mt-2 text-xs text-muted">
                {filteredDonors.length} donor{filteredDonors.length === 1 ? "" : "s"} ·{" "}
                {serverDonors !== null ? "Live network (coarse privacy pins)" : "Server unreachable"}
              </p>
            </div>

            <div className="mt-4 space-y-2">
              {serverDonors === null ? (
                <p className="text-sm text-muted">Loading donor directory…</p>
              ) : filteredDonors.length === 0 ? (
                <p className="text-sm text-muted">No donors match your search yet. Register on the right to help others nearby.</p>
              ) : (
                filteredDonors.map((d) => {
                  const revealed = revealedPhones[d.id];
                  return (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {d.name}
                          {!d.available && (
                            <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-muted">
                              Paused
                            </span>
                          )}
                          {d.eligible === false && (
                            <span className="ml-2 rounded-full bg-warning/10 px-2 py-0.5 text-[10px] text-warning">
                              Cooldown until {d.nextEligibleDate}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted">
                          {d.area}
                          {d.hasPhone && <span className="ml-2">· {revealed || d.phone}</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emergency/15 px-2.5 py-0.5 font-semibold text-emergency">{d.group}</span>
                        {d.hasPhone && !revealed && (
                          <button
                            type="button"
                            onClick={() => revealContact(d.id)}
                            disabled={revealingId === d.id}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary/50 disabled:opacity-50"
                          >
                            {revealingId === d.id ? "Revealing…" : "Reveal phone"}
                          </button>
                        )}
                        {revealed && revealed !== "No phone listed" && (
                          <a href={`tel:${revealed.replace(/\s/g, "")}`} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">
                            Call
                          </a>
                        )}
                        {d.isOwner && (
                          <>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => logDonation(d.id)}
                              className="rounded-lg border border-primary/40 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
                            >
                              Log Donation (90d)
                            </button>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => toggleAvailability(d)}
                              className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:border-primary/50 disabled:opacity-50"
                            >
                              {d.available ? "Pause" : "Resume"}
                            </button>
                            <button
                              type="button"
                              disabled={busyActionId === d.id}
                              onClick={() => removeDonor(d.id)}
                              className="rounded-lg border border-emergency/40 px-2.5 py-1.5 text-xs font-medium text-emergency hover:bg-emergency/10 disabled:opacity-50"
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

          <div className="space-y-6">
            <section className="glass rounded-2xl p-5">
              <h2 className="mb-1 font-display font-semibold">Register as a blood donor</h2>
              <p className="mb-4 text-xs text-muted">
                Uses your GPS or geocodes your area automatically. Coordinates are coarsened and phones stay masked until requested.
              </p>
              <div className="grid gap-2.5">
                <input className={inp} placeholder="Full name" value={donorForm.name} onChange={(e) => setDonorForm({ ...donorForm, name: e.target.value })} />
                <select className={inp} value={donorForm.group} onChange={(e) => setDonorForm({ ...donorForm, group: e.target.value })}>
                  {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
                </select>
                <input className={inp} placeholder="Area / District (e.g. Dhanmondi, Dhaka)" value={donorForm.area} onChange={(e) => setDonorForm({ ...donorForm, area: e.target.value })} />
                <input className={inp} placeholder="Phone (+880 1XXX-XXXXXX)" value={donorForm.phone} onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" disabled={submitting} onClick={registerDonor} className="rounded-lg bg-emergency px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {submitting ? "Publishing…" : "Register as donor"}
                </button>
                <button type="button" onClick={requestLocation} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm font-medium">
                  <LocateFixed className="h-3.5 w-3.5 text-primary" />
                  {geoLoading ? "Locating…" : gpsCoords ? "GPS set" : "Use my GPS"}
                </button>
              </div>
              {gpsCoords && (
                <p className="mt-2 text-xs text-muted">
                  Coarse pin ready (~{gpsCoords.lat.toFixed(2)}, {gpsCoords.lng.toFixed(2)})
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

const inp = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary/60";
