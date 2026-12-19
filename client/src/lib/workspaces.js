// Single source of truth for HealthORE's 3-workspace navigation architecture.

export const WORKSPACES = [
  {
    id: "me",
    key: "ws.me",
    label: "Me & Family",
    shortLabel: "Me",
    defaultHref: "/dashboard",
    desc: "Personal health, family member pages, care vault & QR ID",
    items: [
      {
        href: "/dashboard",
        matchPrefixes: ["/dashboard"],
        key: "nav.today",
        label: "Today",
        desc: "Daily doses, vitals & check-ins",
        iconName: "LayoutDashboard",
        accent: "text-blue-600 dark:text-blue-400",
      },
      {
        href: "/family",
        matchPrefixes: ["/family"],
        key: "nav.family",
        label: "Family",
        desc: "Per-member health pages & Care Circle",
        iconName: "UsersRound",
        accent: "text-violet-600 dark:text-violet-400",
      },
      {
        href: "/docs",
        matchPrefixes: ["/docs"],
        key: "nav.careVault",
        label: "Care Vault",
        desc: "Prescriptions, documents & history",
        iconName: "FileText",
        accent: "text-blue-600 dark:text-blue-400",
      },
      {
        href: "/profile",
        matchPrefixes: ["/profile"],
        key: "nav.healthId",
        label: "Health ID",
        desc: "Opaque QR card & Doctor Access",
        iconName: "IdCard",
        accent: "text-violet-600 dark:text-violet-400",
      },
    ],
  },
  {
    id: "services",
    key: "ws.services",
    label: "Services",
    shortLabel: "Services",
    defaultHref: "/appointments",
    desc: "Doctor appointments, Care Finder, offline first aid & SOS",
    items: [
      {
        href: "/appointments",
        matchPrefixes: ["/appointments"],
        key: "nav.doctors",
        label: "Doctors",
        desc: "Book doctors or register practice",
        iconName: "Stethoscope",
        accent: "text-emerald-600 dark:text-emerald-400",
      },
      {
        href: "/symptom-checker",
        matchPrefixes: ["/symptom-checker"],
        key: "nav.doctorGuide",
        label: "Doctor Guide",
        desc: "Match symptoms to the right specialist",
        iconName: "Activity",
        accent: "text-blue-600 dark:text-blue-400",
      },
      {
        href: "/hospitals",
        matchPrefixes: ["/hospitals"],
        key: "nav.careFinder",
        label: "Care Finder",
        desc: "Live hospitals, clinics & pharmacies",
        iconName: "Hospital",
        accent: "text-blue-600 dark:text-blue-400",
      },
      {
        href: "/noakhali-hospitals",
        matchPrefixes: ["/noakhali-hospitals"],
        key: "nav.noakhaliHospitals",
        label: "Hospitals",
        desc: "Sonaimuri & Noakhali beds & contacts",
        iconName: "Building2",
        accent: "text-emerald-600 dark:text-emerald-400",
      },
      {
        href: "/first-aid",
        matchPrefixes: ["/first-aid"],
        key: "nav.firstAid",
        label: "First Aid",
        desc: "Offline emergency playbooks & CPR",
        iconName: "HeartPulse",
        accent: "text-rose-600 dark:text-rose-400",
      },
      {
        href: "/scan",
        matchPrefixes: ["/scan"],
        key: "nav.scanQr",
        label: "Scan QR",
        desc: "Scan Health Card QR offline or online",
        iconName: "QrCode",
        accent: "text-blue-600 dark:text-blue-400",
      },
      {
        href: "/emergency",
        matchPrefixes: ["/emergency"],
        key: "nav.emergency",
        label: "Emergency",
        desc: "3-stage SOS beacon & 999 dispatch",
        iconName: "Siren",
        accent: "text-rose-600 dark:text-rose-400",
      },
      {
        href: "/ai-assistant",
        matchPrefixes: ["/ai-assistant"],
        key: "nav.copilot",
        label: "AI Copilot",
        desc: "Clinical guidance & Rx checks",
        iconName: "Sparkles",
        accent: "text-violet-600 dark:text-violet-400",
      },
      {
        href: "/medilens",
        matchPrefixes: ["/medilens"],
        key: "nav.medilens",
        label: "MediLens AI",
        desc: "Camera medicine & lab explainer",
        iconName: "ScanLine",
        accent: "text-emerald-600 dark:text-emerald-400",
      },
      {
        href: "/emergency-history",
        matchPrefixes: ["/emergency-history"],
        key: "nav.incidentLog",
        label: "Incident Log",
        desc: "Timestamped emergency audit log",
        iconName: "History",
        accent: "text-zinc-600 dark:text-zinc-300",
      },
    ],
  },
  {
    id: "community",
    key: "ws.community",
    label: "Community",
    shortLabel: "Community",
    defaultHref: "/community",
    desc: "Blood rescue network & live neighborhood alerts",
    items: [
      {
        href: "/community",
        matchPrefixes: ["/community"],
        key: "nav.blood",
        label: "Blood Network",
        desc: "Urgent blood requests & donors",
        iconName: "Droplet",
        accent: "text-rose-600 dark:text-rose-400",
      },
      {
        href: "/alerts",
        matchPrefixes: ["/alerts"],
        key: "nav.liveAlerts",
        label: "Live Alerts",
        desc: "Real-time community SOS feed",
        iconName: "Bell",
        accent: "text-violet-600 dark:text-violet-400",
      },
    ],
  },
];

export function isItemActive(pathname, item) {
  if (!pathname || !item) return false;
  const prefixes = item.matchPrefixes || [item.href];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function getWorkspaceForPath(pathname = "/dashboard") {
  for (const ws of WORKSPACES) {
    if (ws.items.some((item) => isItemActive(pathname, item))) {
      return ws;
    }
  }
  if (pathname?.startsWith("/account")) {
    return WORKSPACES[0];
  }
  return WORKSPACES[0];
}
