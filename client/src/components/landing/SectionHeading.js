"use client";

/**
 * Formal, centered minimal two-line section heading with subtle tinted lead line
 * and a refined vector underline stroke that draws cleanly on scroll.
 */
export default function SectionHeading({
  accentLine,
  mainLine,
  description,
  align = "center",
}) {
  const isCenter = align === "center";

  return (
    <div
      className={`gsap-reveal flex flex-col ${
        isCenter ? "mx-auto max-w-3xl items-center text-center" : "max-w-2xl items-start text-left"
      }`}
    >
      <h2 className="font-landing-headline text-[27px] leading-[1.14] font-semibold tracking-[-0.035em] text-balance min-[375px]:text-[31px] sm:text-[42px] sm:leading-[1.12] lg:text-[48px]">
        <span className="block text-teal-700 dark:text-teal-400">
          {accentLine}
        </span>
        <span className="mt-0.5 block text-slate-950 dark:text-white">
          {mainLine}
        </span>
      </h2>

      {/* Minimal signature underline flourish */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 18"
        fill="none"
        className={`gsap-underline mt-3 h-3.5 w-32 text-teal-600/80 sm:mt-3.5 sm:w-44 dark:text-teal-400/80 ${
          isCenter ? "mx-auto" : ""
        }`}
      >
        <path
          d="M4 11.5C58 5.2 138 3.2 214 6.5C154 8.4 98 11.4 62 15.2C112 13.4 166 11.2 216 10.4"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {description && (
        <p
          className={`mt-3.5 max-w-[56ch] text-[14.5px] leading-[1.62] text-pretty text-slate-600 sm:mt-4 sm:text-[16.5px] sm:leading-[1.65] dark:text-slate-400 ${
            isCenter ? "mx-auto" : ""
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
