import Link from "next/link";
import { Compass } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <Link href="/" className="mb-8 inline-flex items-center gap-2 font-display text-base font-bold text-text">
        <BrandLogo className="h-6.5 w-auto shrink-0 object-contain" />
        <span>
          Health<span className="text-primary">ORE</span>
        </span>
      </Link>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Compass className="h-6 w-6" />
      </span>
      <p className="mt-4 font-display text-5xl font-extrabold text-primary tabular-nums">404</p>
      <h1 className="mt-2 font-display text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        The page you’re looking for doesn’t exist or has moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white">Go home</Link>
        <Link href="/emergency" className="glass glass-hover rounded-xl px-5 py-2.5 text-sm font-semibold">Emergency SOS</Link>
      </div>
    </div>
  );
}
