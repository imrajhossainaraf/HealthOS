"use client";

import { useEffect, useState } from "react";

// Skip the opacity-0 entrance animation on the very first SSR load so above-the-fold
// FCP and LCP paint immediately; replay the subtle transition on client route changes.
let hasHydratedOnce = false;

export default function Template({ children }) {
  const [animate] = useState(() => hasHydratedOnce);

  useEffect(() => {
    hasHydratedOnce = true;
  }, []);

  return <div className={animate ? "animate-page-enter" : undefined}>{children}</div>;
}
