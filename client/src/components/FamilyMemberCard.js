"use client";

import Link from "next/link";
import { ArrowRight, Heart, User, UsersRound, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/WorkspacePrimitives";

const RISK_TONE = {
  Low: "emerald",
  Medium: "amber",
  High: "rose",
};

const RELATION_ICON = {
  Parent: UsersRound,
  Child: User,
  Spouse: Heart,
  Other: User,
};

export default function FamilyMemberCard({
  member,
  onSelect,
  onRemove,
  selected,
  href,
  rxCount = 0,
}) {
  const risk = member.risk || "Low";
  const Icon = RELATION_ICON[member.relation] || User;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.();
        }
      }}
      className={`app-panel cursor-pointer p-4 transition-[border-color,box-shadow] duration-150 hover:border-violet-500/35 dark:hover:border-violet-400/35 ${
        selected
          ? "border-violet-500/50 ring-2 ring-violet-500/20 dark:border-violet-400/50 dark:ring-violet-400/20"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3 text-left">
          <span className="grid h-9.5 w-9.5 shrink-0 place-items-center overflow-hidden rounded-xl border border-violet-500/20 bg-violet-500/[0.08] text-violet-600 dark:border-violet-400/25 dark:bg-violet-500/[0.12] dark:text-violet-300">
            {member.photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={member.photoDataUrl}
                alt={member.name || "Member"}
                className="h-full w-full object-cover"
              />
            ) : (
              <Icon className="h-4.5 w-4.5" strokeWidth={1.85} />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate font-landing-headline text-[14.5px] font-semibold text-zinc-950 dark:text-white">
              {member.name}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              <span>{member.relation}</span>
              {member.bloodGroup && (
                <>
                  <span>·</span>
                  <span className="app-mono font-semibold text-rose-600 dark:text-rose-400">
                    {member.bloodGroup}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-zinc-400 transition-colors hover:bg-black/[0.05] hover:text-rose-600 dark:hover:bg-white/[0.08] dark:hover:text-rose-400"
          aria-label={`Remove ${member.name}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={RISK_TONE[risk] || "neutral"}>{risk} risk</StatusBadge>
        {rxCount > 0 && (
          <StatusBadge tone="blue" mono>
            {rxCount} Rx
          </StatusBadge>
        )}
        {member.alert && <StatusBadge tone="amber">{member.alert}</StatusBadge>}
      </div>

      {member.conditions?.length > 0 && (
        <p className="mt-2.5 truncate text-[12px] text-slate-500 dark:text-slate-400">
          Conditions: {member.conditions.join(", ")}
        </p>
      )}

      {href && (
        <div className="mt-3 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.07]">
          <Link
            href={href}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <span>Open Health Page</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
