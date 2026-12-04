import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

const TITLE = "Emergency SOS, 999 Dial & Offline First Aid";
const DESCRIPTION =
  "Immediate 999 ambulance access, 3-stage SOS escalation to family and nearby responders, nearby hospital finder, and offline step-by-step CPR, choking, burns, stroke, and heart attack first aid guides.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/emergency",
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${TITLE} · ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/emergency",
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} · ${SITE_NAME}`,
    description: DESCRIPTION,
  },
};

const EMERGENCY_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "MedicalWebPage",
  "@id": `${absoluteUrl("/emergency")}#webpage`,
  url: absoluteUrl("/emergency"),
  name: `${TITLE} · ${SITE_NAME}`,
  description: DESCRIPTION,
  isPartOf: { "@id": `${SITE_URL}/#website` },
  inLanguage: "en",
  medicalAudience: {
    "@type": "MedicalAudience",
    audienceType: "Patient",
  },
  about: [
    { "@type": "MedicalCondition", name: "Cardiac arrest (CPR)" },
    { "@type": "MedicalCondition", name: "Choking" },
    { "@type": "MedicalCondition", name: "Burns" },
    { "@type": "MedicalCondition", name: "Stroke" },
    { "@type": "MedicalCondition", name: "Heart Attack" },
  ],
};

export default function EmergencyLayout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(EMERGENCY_JSON_LD) }}
      />
      {children}
    </>
  );
}
