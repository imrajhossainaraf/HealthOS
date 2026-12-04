import "./globals.css";
import AuthGate from "@/components/AuthGate";
import AppBackground from "@/components/AppBackground";
import AppShell from "@/components/AppShell";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { AuthProvider } from "@/lib/auth";
import { ToastProvider } from "@/lib/toast";
import { LocationProvider } from "@/lib/location";
import { BeaconProvider } from "@/lib/beacon";
import { ActiveMemberProvider } from "@/lib/activeMember";
import { CopilotProvider } from "@/lib/copilot";
import { I18nProvider } from "@/lib/i18n";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
  getGaMeasurementId,
  getGoogleSiteVerification,
} from "@/lib/site";

const GA_MEASUREMENT_ID = getGaMeasurementId();
const GOOGLE_SITE_VERIFICATION = getGoogleSiteVerification();

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · HealthOS",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  manifest: "/manifest.json",
  category: "health",
  keywords: [
    "HealthOS",
    "emergency SOS",
    "family health vault",
    "medical QR ID",
    "blood donation network",
    "emergency response",
    "prescriptions",
    "offline first aid",
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  ...(GOOGLE_SITE_VERIFICATION
    ? { verification: { google: GOOGLE_SITE_VERIFICATION } }
    : {}),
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
    <html lang="en" suppressHydrationWarning className="h-full">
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
        <GoogleAnalytics gaId={GA_MEASUREMENT_ID} />
      </body>
    </html>
  );
}
