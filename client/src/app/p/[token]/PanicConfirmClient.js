"use client";

import { useState } from "react";
import { CheckCircle2, MapPin, PhoneCall, Siren } from "lucide-react";
import { alertApi } from "@/lib/api";
import { SpecularTopLine, StatusBadge } from "@/components/ui/WorkspacePrimitives";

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
      <div className="app-panel-elevated relative overflow-hidden border-emerald-600/35 p-6 text-center">
        <SpecularTopLine />
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-emerald-600/20 bg-emerald-600/[0.08] text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <h1 className="mt-3 font-landing-headline text-[20px] font-semibold text-slate-950 dark:text-white">
          {sendState.data?.name
            ? `${sendState.data.name}'s contacts notified`
            : "Contacts notified"}
        </h1>
        {sendState.data?.notified > 0 ? (
          <p className="mt-1.5 text-[13.5px] text-slate-600 dark:text-slate-400">
            Emailed <span className="app-mono font-semibold">{sendState.data.notified}</span>{" "}
            emergency contact{sendState.data.notified === 1 ? "" : "s"}
            {sendState.data.toasted > 0 ? ` · ${sendState.data.toasted} alerted live` : ""}.
          </p>
        ) : (
          <p className="mt-1.5 text-[13.5px] text-amber-700 dark:text-amber-300">
            This person has no guardian or emergency contacts on file yet.
          </p>
        )}
        <a href="tel:999" className="app-btn-danger mt-5 w-full px-5 py-2.5 text-[13px]">
          <PhoneCall className="h-4 w-4" />
          <span>If life-threatening, call 999 now</span>
        </a>
      </div>
    );
  }

  return (
    <div className="app-panel-elevated relative overflow-hidden border-rose-500/35 p-6 text-center">
      <SpecularTopLine tone="rose" />
      <div className="flex justify-center">
        <StatusBadge tone="rose" dot>
          Emergency Panic Link
        </StatusBadge>
      </div>
      <h1 className="mt-3 font-landing-headline text-[21px] font-semibold tracking-[-0.025em] text-slate-950 dark:text-white">
        Alert {displayName}&apos;s contacts?
      </h1>
      <p className="mt-1.5 text-[13.5px] text-slate-600 dark:text-slate-400">
        Tap confirm below to immediately notify their guardian and emergency contacts.
      </p>

      <div className="mt-5 space-y-2.5 text-left">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="Optional note (e.g. Roadside accident near Gate 2)"
          className="app-input"
        />
        <button
          type="button"
          onClick={attachLocation}
          disabled={locBusy}
          className="app-btn-secondary w-full px-4 py-2 text-[12.5px]"
        >
          {locBusy ? (
            "Getting GPS coordinates…"
          ) : coords ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="app-mono">
                GPS attached ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
              </span>
            </>
          ) : (
            <>
              <MapPin className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              <span>Attach current GPS location (recommended)</span>
            </>
          )}
        </button>
      </div>

      {sendState.status === "error" && (
        <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-3 text-[13px] font-medium text-rose-700 dark:text-rose-300">
          {sendState.error}
        </p>
      )}

      <button
        type="button"
        onClick={confirmAndSend}
        disabled={sendState.status === "sending"}
        className="app-btn-danger mt-5 w-full px-5 py-3 text-[13.5px]"
      >
        <Siren className="h-4 w-4" />
        <span>
          {sendState.status === "sending"
            ? "Sending alert…"
            : "Confirm & Notify Emergency Contacts"}
        </span>
      </button>

      <p className="mt-4 text-[12px] text-slate-500 dark:text-slate-400">
        For life-threatening emergencies, call{" "}
        <a
          href="tel:999"
          className="font-semibold text-rose-700 underline dark:text-rose-400"
        >
          999
        </a>{" "}
        immediately.
      </p>
    </div>
  );
}
