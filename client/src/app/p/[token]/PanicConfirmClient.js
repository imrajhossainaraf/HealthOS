"use client";

import { useState } from "react";
import { CheckCircle2, MapPin, Siren } from "lucide-react";
import { alertApi } from "@/lib/api";

export default function PanicConfirmClient({ token, displayName }) {
  const [note, setNote] = useState("");
  const [coords, setCoords] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [sendState, setSendState] = useState({ status: "idle", data: null, error: null });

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

  if (sendState.status === "sent") {
    return (
      <div className="rounded-2xl border border-success/50 bg-surface p-6 text-center">
        <p className="flex items-center justify-center gap-1.5 font-display text-xs uppercase tracking-widest text-success">
          <CheckCircle2 className="h-4 w-4" /> Alert sent
        </p>
        <h1 className="mt-1 font-display text-xl font-bold">
          {sendState.data?.name
            ? `${sendState.data.name}'s contacts notified`
            : "Contacts notified"}
        </h1>
        {sendState.data?.notified > 0 ? (
          <p className="mt-2 text-sm text-muted">
            Emailed <b>{sendState.data.notified}</b> emergency contact
            {sendState.data.notified === 1 ? "" : "s"}
            {sendState.data.toasted > 0 ? ` · ${sendState.data.toasted} alerted live` : ""}.
          </p>
        ) : (
          <p className="mt-2 text-sm text-warning">
            This person has no guardian or emergency contacts on file yet.
          </p>
        )}
        <p className="mt-4 rounded-xl bg-emergency/10 px-4 py-3 text-sm font-medium text-emergency">
          If this is life-threatening, call{" "}
          <a href="tel:999" className="underline">
            999
          </a>{" "}
          now.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-emergency/40 bg-surface p-6 text-center">
      <p className="font-display text-xs uppercase tracking-widest text-emergency">
        Emergency Panic Link
      </p>
      <h1 className="mt-1 font-display text-xl font-bold">
        Alert {displayName}&apos;s contacts?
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
        For life-threatening emergencies, call{" "}
        <a href="tel:999" className="font-bold underline">
          999
        </a>{" "}
        immediately.
      </p>
    </div>
  );
}
