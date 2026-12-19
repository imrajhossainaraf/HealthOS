"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "healthos:lang";

const DICT = {
  en: {
    "ws.me": "Me & Family",
    "ws.services": "Services",
    "ws.community": "Community",
    "nav.today": "Today",
    "nav.emergency": "Emergency",
    "nav.careFinder": "Care Finder",
    "nav.noakhaliHospitals": "Hospitals",
    "nav.careVault": "Care Vault",
    "nav.healthId": "Health ID",
    "nav.family": "Family",
    "nav.doctors": "Doctors",
    "nav.doctorGuide": "Doctor Guide",
    "nav.firstAid": "First Aid",
    "nav.scanQr": "Scan QR",
    "nav.copilot": "AI Copilot",
    "nav.medilens": "MediLens AI",
    "nav.blood": "Blood Network",
    "nav.liveAlerts": "Live Alerts",
    "nav.incidentLog": "Incident Log",
    "nav.account": "Account & Security",
    "shell.careContext": "Care Context",
    "shell.manage": "Manage",
    "shell.askCopilot": "Ask AI Copilot",
    "shell.connected": "Connected",
    "shell.connecting": "Connecting",
    "shell.signOut": "Sign out",
    "today.imOkay": "I'm Okay Today",
    "today.checkedIn": "Checked in",
    "today.shareDoctor": "Share 24h Doctor Summary",
    "today.meds": "Today's Medications",
    "today.vitals": "Quick Vitals Log",
    "today.careCircle": "Care Circle Status",
  },
  bn: {
    "ws.me": "আমি ও পরিবার",
    "ws.services": "স্বাস্থ্যসেবা",
    "ws.community": "কমিউনিটি",
    "nav.today": "আজকের কেয়ার",
    "nav.emergency": "জরুরি SOS",
    "nav.careFinder": "হাসপাতাল ও ফার্মেসি",
    "nav.noakhaliHospitals": "হাসপাতাল",
    "nav.careVault": "প্রেসক্রিপশন ও রেকর্ড",
    "nav.healthId": "হেলথ আইডি",
    "nav.family": "পরিবার ও সদস্য",
    "nav.doctors": "ডাক্তার ও অ্যাপয়েন্টমেন্ট",
    "nav.doctorGuide": "কোন ডাক্তার দেখাবেন",
    "nav.firstAid": "প্রাথমিক চিকিৎসা",
    "nav.scanQr": "হেলথ QR স্ক্যান",
    "nav.copilot": "AI সহায়ক",
    "nav.medilens": "মেডিলেন্স AI",
    "nav.blood": "রক্তের নেটওয়ার্ক",
    "nav.liveAlerts": "লাইভ অ্যালার্ট",
    "nav.incidentLog": "ঘটনার ইতিহাস",
    "nav.account": "অ্যাকাউন্ট ও নিরাপত্তা",
    "shell.careContext": "যার জন্য দেখছেন",
    "shell.manage": "পরিচালনা",
    "shell.askCopilot": "AI সহায়ক",
    "shell.connected": "সংযুক্ত",
    "shell.connecting": "সংযোগ হচ্ছে",
    "shell.signOut": "লগ আউট",
    "today.imOkay": "আমি আজ ভালো আছি",
    "today.checkedIn": "চেক-ইন সম্পন্ন",
    "today.shareDoctor": "২৪ ঘণ্টার ডাক্তার সামারি",
    "today.meds": "আজকের ওষুধের তালিকা",
    "today.vitals": "দ্রুত ভাইটালস রেকর্ড",
    "today.careCircle": "কেয়ার সার্কেল অবস্থা",
  },
};

const I18nContext = createContext({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: (_k, fallback) => fallback || _k,
});

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "bn") {
        queueMicrotask(() => setLangState("bn"));
      }
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, []);

  const setLang = useCallback((next) => {
    const resolved = next === "bn" ? "bn" : "en";
    setLangState(resolved);
    try {
      window.localStorage.setItem(STORAGE_KEY, resolved);
    } catch {
      // Ignore.
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "bn" ? "en" : "bn");
  }, [lang, setLang]);

  const t = useCallback(
    (key, fallback) => DICT[lang]?.[key] ?? DICT.en[key] ?? fallback ?? key,
    [lang]
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
