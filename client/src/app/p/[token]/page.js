"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { CheckCircle2, MapPin, Siren } from "lucide-react";
import { alertApi } from "@/lib/api";
import BrandLogo from "@/components/BrandLogo";

/**
 * Confirmation-gated panic link (/p/<panicToken>).
 * Opening the link only validates the token — the alert is NOT sent until the
 * user explicitly taps "Confirm & Notify Emergency Contacts". This stops link
 * previews and accidental taps from spamming SOS emails.
 */
export default function PanicLinkPage({ params }) {
  const { token } = use(params);
  const [preview, setPreview] = useState({ status: "loading", displayName: "", error: null });
  const [note, setNote] = useState("");
  const [coords, setCoords] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [sendState, setSendState] = useState({ status: "idle", data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    alertApi
      .previewPanic(token)
      .then((res) => {
        if (!cancelled) setPreview({ status: "ready", displayName: res.displayName, error: null });
      })
      .catch((e) => {
        if (!cancelled) {
          setPreview({
            status: "invalid",
            displayName: "",
            error: e?.message || "Invalid or revoked panic link",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const attachLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocBusy(false);
      },
      () => setLocBusy(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const confirmAndSend = async () => {
    setSendState({ status: "sending", data: null, error: null });
    try {
      const payload = {
        confirm: true,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      };
      const data = await alertApi.triggerPanic(token, payload);
      setSendState({ status: "sent", data, error: null });
    } catch (e) {
      setSendState({
        status: "error",
        data: null,
        error: e?.message || "Could not send emergency alert",
      });
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="mb-4 flex items-center justify-center">
        <Link href="/" className="inline-flex items-center gap-2 font-display text-base font-bold text-text">
          <BrandLogo className="h-6 w-auto shrink-0 object-contain" />
          <span>
            Health<span className="text-primary">ORE</span>
          </span>
        </Link>
      </div>

      {preview.status === "loading" && (
        <Card accent="border-border">
          <p className="text-sm text-muted">Checking emergency link…</p>
        </Card>
      )}

      {preview.status === "invalid" && (
        <Card accent="border-emergency/50">
          <p className="font-display text-lg font-semibold text-emergency">Link unavailable</p>
          <p className="mt-1 text-sm text-muted">{preview.error}</p>
          <p className="mt-4 rounded-xl bg-emergency/10 px-4 py-3 text-sm font-medium text-emergency">
            In an emergency, call <a href="tel:999" className="underline">999</a> directly.
          </p>
        </Card>
      )}

      {preview.status === "ready" && sendState.status !== "sent" && (
        <Card accent="border-emergency/40">
          <p className="font-display text-xs uppercase tracking-widest text-emergency">
            Emergency Panic Link
          </p>
          <h1 className="mt-1 font-display text-xl font-bold">
            Alert {preview.displayName}&apos;s contacts?
          </h1>
          <p className="mt-2 text-sm text-muted">
            Tap confirm below to immediately notify their guardian and emergency contacts.
          </p>

          <div className="mt-4 space-y-3 text-left">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              placeholder="Optional note (e.g. Roadside accident near Gate 2)"
              className="w-full rounded-lg border border-border bg-base px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={attachLocation}
              disabled={locBusy}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-medium hover:border-primary/50"
            >
              {locBusy ? (
                "Getting GPS coordinates…"
              ) : coords ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  {`GPS attached (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`}
                </>
              ) : (
                <>
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  Attach current GPS location (recommended)
                </>
              )}
            </button>
          </div>

          {sendState.status === "error" && (
            <p className="mt-3 rounded-lg border border-emergency/40 bg-emergency/10 p-3 text-sm text-emergency">
              {sendState.error}
            </p>
          )}

          <button
            type="button"
            onClick={confirmAndSend}
            disabled={sendState.status === "sending"}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emergency px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emergency/25 disabled:opacity-60"
          >
            <Siren className="h-4 w-4" />
            {sendState.status === "sending"
              ? "Sending alert…"
              : "Confirm & Notify Emergency Contacts"}
          </button>

          <p className="mt-4 rounded-xl bg-emergency/10 px-4 py-3 text-xs font-medium text-emergency">
            For life-threatening emergencies, call <a href="tel:999" className="underline font-bold">999</a> immediately.
          </p>
        </Card>
      )}

      {sendState.status === "sent" && (
        <Card accent="border-success/50">
          <p className="flex items-center justify-center gap-1.5 font-display text-xs uppercase tracking-widest text-success">
            <CheckCircle2 className="h-4 w-4" /> Alert sent
          </p>
          <h1 className="mt-1 font-display text-xl font-bold">
            {sendState.data?.name ? `${sendState.data.name}'s contacts notified` : "Contacts notified"}
          </h1>
          {sendState.data?.notified > 0 ? (
            <p className="mt-2 text-sm text-muted">
              Emailed <b>{sendState.data.notified}</b> emergency contact{sendState.data.notified === 1 ? "" : "s"}
              {sendState.data.toasted > 0 ? ` · ${sendState.data.toasted} alerted live` : ""}.
            </p>
          ) : (
            <p className="mt-2 text-sm text-warning">
              This person has no guardian or emergency contacts on file yet.
            </p>
          )}
          <p className="mt-4 rounded-xl bg-emergency/10 px-4 py-3 text-sm font-medium text-emergency">
            If this is life-threatening, call <a href="tel:999" className="underline">999</a> now.
          </p>
        </Card>
      )}
    </div>
  );
}

function Card({ children, accent }) {
  return <div className={`rounded-2xl border bg-surface p-6 text-center ${accent}`}>{children}</div>;
}
