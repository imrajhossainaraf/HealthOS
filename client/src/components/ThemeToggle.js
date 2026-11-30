"use client";

import { Moon, Sun } from "lucide-react";
import { toggleThemeWithWave } from "@/lib/theme";

/**
 * Light / dark switch. Icon morph is pure CSS (driven by <html class="dark">),
 * and clicking fires a circular wave that expands from this button.
 */
export default function ThemeToggle({ className = "" }) {
  return (
    <button
      type="button"
      onClick={(e) => toggleThemeWithWave(e.currentTarget)}
      aria-label="Toggle light and dark mode"
      title="Switch light / dark mode"
      className={`theme-toggle ${className}`}
    >
      <Sun className="theme-icon theme-icon-sun" strokeWidth={2.2} />
      <Moon className="theme-icon theme-icon-moon" strokeWidth={2.2} />
    </button>
  );
}
