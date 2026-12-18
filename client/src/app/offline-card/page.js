import OfflineCardHashClient from "@/components/OfflineCardHashClient";
import { PublicCardShell } from "@/components/ui/WorkspacePrimitives";

export const dynamic = "force-static";

export const metadata = {
  title: "Offline Emergency Health ID",
  description: "Offline-capable emergency medical identity decoded locally from QR data.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function OfflineCardPage() {
  return (
    <PublicCardShell maxWidth="max-w-3xl" backHref="/scan" backLabel="Scanner">
      <OfflineCardHashClient />
    </PublicCardShell>
  );
}
