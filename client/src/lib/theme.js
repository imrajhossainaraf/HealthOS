"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "healthos:theme";
const CHANGE_EVENT = "healthos:theme-change";
const WAVE_MS = 680;

function subscribe(callback) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

const getSnapshot = () =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";
const getServerSnapshot = () => "light";

/** Current theme ("light" | "dark"), kept in sync with <html class="dark">. */
export function useTheme() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function applyTheme(next) {
  const root = document.documentElement;
  root.dataset.theme = next;
  root.classList.toggle("dark", next === "dark");
  root.style.colorScheme = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage may be unavailable (private mode) — theme still applies for this session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function buildWave(next, x, y, radius) {
  const wave = document.createElement("div");
  wave.className = "theme-wave";
  wave.dataset.to = next;
  [0, 95].forEach((delay, i) => {
    const ring = document.createElement("div");
    ring.className = "theme-wave-ring";
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.style.width = `${radius * 2}px`;
    ring.style.height = `${radius * 2}px`;
    ring.style.setProperty("--wave-delay", `${delay}ms`);
    ring.style.setProperty("--wave-dur", `${WAVE_MS}ms`);
    ring.style.opacity = String(1 - i * 0.35);
    wave.appendChild(ring);
  });
  return wave;
}

/**
 * Toggle light/dark with a circular wave that expands from `originEl`
 * (the clicked button). Uses the View Transitions API for the live theme
 * reveal and falls back to rings-only where unsupported.
 */
export function toggleThemeWithWave(originEl) {
  const root = document.documentElement;
  const next = root.classList.contains("dark") ? "light" : "dark";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    applyTheme(next);
    return;
  }

  const rect = originEl?.getBoundingClientRect?.();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const wave = buildWave(next, x, y, radius);
  const cleanup = () => wave.remove();

  if (typeof document.startViewTransition !== "function") {
    applyTheme(next);
    document.body.appendChild(wave);
    requestAnimationFrame(() => wave.classList.add("is-running"));
    window.setTimeout(cleanup, WAVE_MS + 500);
    return;
  }

  const transition = document.startViewTransition(() => {
    applyTheme(next);
    document.body.appendChild(wave);
  });

  transition.ready
    .then(() => {
      wave.classList.add("is-running");
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: WAVE_MS,
          easing: "cubic-bezier(0.4, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => wave.classList.add("is-running"));

  transition.finished.finally(cleanup);
}
