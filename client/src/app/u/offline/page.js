import OfflineCardHashClient from "@/components/OfflineCardHashClient";
import { PublicCardShell } from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-static";

export const metadata = {
  title: "Emergency Health ID (Offline Snapshot)",
  description: "Privacy-filtered emergency medical profile card decoded directly from QR data.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function OfflinePublicUserCardPage() {
  return (
    <PublicCardShell maxWidth="max-w-3xl" backHref="/scan" backLabel="Scanner">
      <OfflineCardHashClient />
    </PublicCardShell>
  );
}
