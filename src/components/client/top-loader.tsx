"use client";

/**
 * External dependencies
 */
import { useEffect, useState } from "react";

const SHOW_DELAY_MS = 120;
const TRICKLE_MS = 300;
const FADE_MS = 300;

/**
 * Page changes (`rsc` header) and server actions (`next-action` header) made by the
 * Next.js router. Prefetches and dev hot reloads are left out.
 */
function isRouterRequest(init?: RequestInit): boolean {
  const headers = new Headers(init?.headers);
  if (headers.has("next-router-prefetch") || headers.has("next-hmr-refresh")) {
    return false;
  }
  return headers.has("rsc") || headers.has("next-action");
}

/**
 * Thin bar along the top of the window while a page change or server action is in
 * flight. It wraps `window.fetch`, which the Next.js router calls for both, and
 * finishes once the whole response has streamed in.
 */
export function TopLoader() {
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    const originalFetch = window.fetch;
    let active = 0;
    let showTimer: number | undefined;
    let trickleTimer: number | undefined;
    let hideTimer: number | undefined;

    function start() {
      active += 1;
      if (active > 1) {
        return;
      }
      window.clearTimeout(hideTimer);
      setProgress(null);
      showTimer = window.setTimeout(() => {
        setProgress(0.08);
        trickleTimer = window.setInterval(() => {
          setProgress((p) => (p === null ? p : p + (0.9 - p) * 0.12));
        }, TRICKLE_MS);
      }, SHOW_DELAY_MS);
    }

    function done() {
      active = Math.max(0, active - 1);
      if (active > 0) {
        return;
      }
      window.clearTimeout(showTimer);
      window.clearInterval(trickleTimer);
      setProgress((p) => (p === null ? null : 1));
      hideTimer = window.setTimeout(() => setProgress(null), FADE_MS);
    }

    window.fetch = (input, init) => {
      if (!isRouterRequest(init)) {
        return originalFetch.call(window, input, init);
      }
      start();
      return originalFetch.call(window, input, init).then(
        (res) => {
          res
            .clone()
            .arrayBuffer()
            .catch(() => undefined)
            .finally(done);
          return res;
        },
        (error: unknown) => {
          done();
          throw error;
        },
      );
    };

    return () => {
      window.fetch = originalFetch;
      window.clearTimeout(showTimer);
      window.clearInterval(trickleTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (progress === null) {
    return null;
  }
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div
        className={`h-full origin-left bg-foreground transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${progress >= 1 ? "opacity-0" : "opacity-100"}`}
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
