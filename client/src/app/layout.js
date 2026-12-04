import "./globals.css";
import AuthGate from "@/components/AuthGate";
import AppBackground from "@/components/AppBackground";
import AppShell from "@/components/AppShell";
import { AuthProvider } from "@/lib/auth";
import { ToastProvider } from "@/lib/toast";
import { LocationProvider } from "@/lib/location";
import { BeaconProvider } from "@/lib/beacon";
import { ActiveMemberProvider } from "@/lib/activeMember";
import { CopilotProvider } from "@/lib/copilot";
import { I18nProvider } from "@/lib/i18n";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const DESCRIPTION =
  "Connecting families, medical records, and emergency responders when seconds matter. Emergency SOS, blood donor matching, family care, and smart medical IDs in one platform.";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "HealthOS — Family Care & Emergency Response OS",
    template: "%s · HealthOS",
  },
  description: DESCRIPTION,
  applicationName: "HealthOS",
  manifest: "/manifest.json",
  keywords: [
    "emergency SOS",
    "blood donation",
    "family health",
    "health card",
    "prescriptions",
    "first aid",
  ],
  authors: [{ name: "HealthOS" }],
  openGraph: {
    type: "website",
    siteName: "HealthOS",
    title: "HealthOS — Family Care & Emergency Response OS",
    description: DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "HealthOS — Family Care & Emergency Response OS",
    description: DESCRIPTION,
  },
  robots: { index: true, follow: true },
  verification: {
    google: "K61sEPpn49pgjpdS6znuw8D7qaam6bK5VPwZpJ2hAEU",
  },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfdff" },
    { media: "(prefers-color-scheme: dark)", color: "#090b10" },
  ],
  width: "device-width",
  initialScale: 1,
};

// Runs before first paint so the saved / system theme never flashes the wrong colors.
const THEME_BOOTSTRAP = `(function(){try{var k='healthos:theme';var t=localStorage.getItem(k);if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var r=document.documentElement;r.dataset.theme=t;r.classList.toggle('dark',t==='dark');r.style.colorScheme=t}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-full flex flex-col text-text antialiased">
        <AppBackground />
        <AuthProvider>
          <ToastProvider>
            <LocationProvider>
              <BeaconProvider>
                <I18nProvider>
                  <ActiveMemberProvider>
                    <CopilotProvider>
                      <AppShell>
                        <AuthGate>{children}</AuthGate>
                      </AppShell>
                    </CopilotProvider>
                  </ActiveMemberProvider>
                </I18nProvider>
              </BeaconProvider>
            </LocationProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
