export default function Loading() {
  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-end justify-between border-b border-slate-900/[0.07] pb-6 dark:border-white/[0.07]">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="h-8 w-56 max-w-full animate-pulse rounded-xl bg-slate-950/[0.06] dark:bg-white/[0.06]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-950/[0.05] dark:bg-white/[0.05]" />
        </div>
        <div className="hidden h-9 w-36 animate-pulse rounded-full bg-slate-950/[0.06] sm:block dark:bg-white/[0.06]" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="app-panel h-28 animate-pulse" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="app-panel h-72 animate-pulse lg:col-span-7" />
        <div className="app-panel h-72 animate-pulse lg:col-span-5" />
      </div>
    </div>
  );
}
